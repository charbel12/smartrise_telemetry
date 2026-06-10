from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user, require_permission
from app.models.models import (
    Elevator,
    ElevatorData,
    ElevatorFloorConfig,
    Group,
    PendingConfig,
    User,
    group_elevators,
)
from app.schemas.schemas import (
    DadConfigPayload,
    DashboardSummary,
    ElevatorCreate,
    ElevatorOut,
    ElevatorUpdate,
    PendingConfigOut,
    SyncConfigRequest,
)
from app.services.config_apply import apply_dad_config

router = APIRouter(prefix="/api/elevators", tags=["elevators"])


def _elevator_to_out(e: Elevator) -> ElevatorOut:
    return ElevatorOut(
        elevator_id=e.elevator_id,
        dad_car_id=e.dad_car_id,
        label=e.label,
        num_floors=e.num_floors,
        landing_offset=e.landing_offset,
        bottom_position=e.bottom_position,
        floor_height=e.floor_height,
        group_ids=[g.group_id for g in e.groups],
        floor_configs=e.floor_configs,
        data=e.data,
    )


@router.get("/summary", response_model=DashboardSummary)
async def dashboard_summary(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    total = await db.scalar(select(func.count()).select_from(Elevator))
    online = await db.scalar(select(func.count()).select_from(ElevatorData).where(ElevatorData.online.is_(True)))
    fault = await db.scalar(
        select(func.count()).select_from(ElevatorData).where(ElevatorData.safety_faulted.is_(True))
    )
    active = await db.scalar(select(func.count()).select_from(ElevatorData).where(ElevatorData.speed > 0))
    pending = await db.scalar(
        select(func.count()).select_from(PendingConfig).where(PendingConfig.status == "PENDING")
    )
    online = online or 0
    active = active or 0
    return DashboardSummary(
        total_elevators=total or 0,
        online_elevators=online,
        fault_elevators=fault or 0,
        idle_elevators=max(0, online - active),
        active_elevators=active,
        pending_configs=pending or 0,
    )


@router.get("", response_model=list[ElevatorOut])
async def list_elevators(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
    group_id: UUID | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=500),
):
    query = (
        select(Elevator)
        .options(
            selectinload(Elevator.groups),
            selectinload(Elevator.floor_configs),
            selectinload(Elevator.data),
        )
        .order_by(Elevator.dad_car_id)
    )
    if group_id:
        query = query.join(group_elevators).where(group_elevators.c.group_id == group_id)
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    return [_elevator_to_out(e) for e in result.scalars().all()]


@router.get("/pending-configs/list", response_model=list[PendingConfigOut])
async def list_pending_configs(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    result = await db.execute(
        select(PendingConfig).where(PendingConfig.status == "PENDING").order_by(PendingConfig.received_at.desc())
    )
    return result.scalars().all()


@router.post("/sync", response_model=PendingConfigOut)
async def sync_config(
    body: SyncConfigRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    result = await db.execute(select(PendingConfig).where(PendingConfig.id == body.pending_config_id))
    pending = result.scalar_one_or_none()
    if not pending:
        raise HTTPException(404, "Pending config not found")
    if body.action == "reject":
        pending.status = "REJECTED"
    else:
        try:
            config = DadConfigPayload.model_validate(pending.config_payload)
        except ValidationError as exc:
            raise HTTPException(422, f"Invalid config payload: {exc}") from exc
        await apply_dad_config(db, config)
        pending.status = "APPLIED"
    await db.flush()
    return pending


@router.get("/{elevator_id}", response_model=ElevatorOut)
async def get_elevator(
    elevator_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    result = await db.execute(
        select(Elevator)
        .options(
            selectinload(Elevator.groups),
            selectinload(Elevator.floor_configs),
            selectinload(Elevator.data),
        )
        .where(Elevator.elevator_id == elevator_id)
    )
    elevator = result.scalar_one_or_none()
    if not elevator:
        raise HTTPException(404, "Elevator not found")
    return _elevator_to_out(elevator)


@router.post("", response_model=ElevatorOut)
async def create_elevator(
    body: ElevatorCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    if not body.group_ids:
        raise HTTPException(400, "group_ids required")

    primary_group_id = body.group_ids[0]
    elevator = Elevator(
        dad_car_id=body.dad_car_id,
        primary_group_id=primary_group_id,
        label=body.label,
        num_floors=body.num_floors,
        landing_offset=body.landing_offset,
        bottom_position=body.bottom_position,
        floor_height=body.floor_height,
    )
    db.add(elevator)
    await db.flush()

    groups = await db.execute(select(Group).where(Group.group_id.in_(body.group_ids)))
    elevator.groups = list(groups.scalars().all())

    for i in range(body.num_floors):
        label = str(i) if i > 0 else "G"
        db.add(
            ElevatorFloorConfig(
                elevator_id=elevator.elevator_id,
                floor_index=i,
                front_label=f"{label}-F",
                rear_label=f"{label}-R",
            )
        )

    db.add(ElevatorData(elevator_id=elevator.elevator_id, group_id=primary_group_id, online=False))
    await db.flush()
    await db.refresh(elevator, ["groups", "floor_configs", "data"])
    return _elevator_to_out(elevator)


@router.patch("/{elevator_id}", response_model=ElevatorOut)
async def update_elevator(
    elevator_id: UUID,
    body: ElevatorUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    result = await db.execute(
        select(Elevator)
        .options(selectinload(Elevator.groups), selectinload(Elevator.floor_configs), selectinload(Elevator.data))
        .where(Elevator.elevator_id == elevator_id)
    )
    elevator = result.scalar_one_or_none()
    if not elevator:
        raise HTTPException(404, "Elevator not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(elevator, k, v)
    await db.flush()
    return _elevator_to_out(elevator)

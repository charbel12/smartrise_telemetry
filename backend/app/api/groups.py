from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, case
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_permission
from app.models.models import Group, User, ElevatorData, group_elevators
from app.schemas.schemas import GroupCreate, GroupOut, GroupUpdate, group_to_out

router = APIRouter(prefix="/api/groups", tags=["groups"])


@router.get("", response_model=list[GroupOut])
async def list_groups(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    result = await db.execute(select(Group).order_by(Group.group_name))
    groups = result.scalars().all()

    stats_query = (
        select(
            ElevatorData.group_id,
            func.count(ElevatorData.elevator_id).label("total"),
            func.sum(case((ElevatorData.online == True, 1), else_=0)).label("online"),
            func.sum(case((ElevatorData.safety_faulted == True, 1), else_=0)).label("faulted"),
        )
        .group_by(ElevatorData.group_id)
    )
    stats_result = await db.execute(stats_query)
    stats = {row.group_id: row for row in stats_result.all() if row.group_id is not None}

    out = []
    for g in groups:
        stat = stats.get(g.group_id)
        item = group_to_out(
            g,
            elevator_count=stat.total if stat else 0,
            online_count=stat.online if stat else 0,
            fault_count=stat.faulted if stat else 0,
        )
        out.append(item)
    return out


@router.get("/{group_id}", response_model=GroupOut)
async def get_group(
    group_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    result = await db.execute(select(Group).where(Group.dad_group_id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(404, "Group not found")
    count_result = await db.execute(
        select(func.count()).select_from(group_elevators).where(group_elevators.c.group_id == group.group_id)
    )
    return group_to_out(group, elevator_count=count_result.scalar() or 0)


@router.post("", response_model=GroupOut)
async def create_group(
    body: GroupCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    exists = await db.execute(select(Group.group_id).where(Group.device_id == body.device_id))
    if exists.scalar_one_or_none():
        raise HTTPException(409, "device_id already exists")

    if body.dad_group_id is None:
        result = await db.execute(select(func.max(Group.dad_group_id)))
        max_id = result.scalar()
        body.dad_group_id = (max_id or 0) + 1

    group = Group(**body.model_dump())
    db.add(group)
    await db.flush()
    return group_to_out(group)


@router.patch("/{group_id}", response_model=GroupOut)
async def update_group(
    group_id: int,
    body: GroupUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    result = await db.execute(select(Group).where(Group.dad_group_id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(404, "Group not found")

    patch = body.model_dump(exclude_unset=True, exclude_none=True)
    if "device_id" in patch and patch["device_id"] != group.device_id:
        exists = await db.execute(select(Group.group_id).where(Group.device_id == patch["device_id"]))
        if exists.scalar_one_or_none():
            raise HTTPException(409, "device_id already exists")

    for k, v in patch.items():
        setattr(group, k, v)
    await db.flush()
    return group_to_out(group)


@router.delete("/{group_id}")
async def delete_group(
    group_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    result = await db.execute(select(Group).where(Group.dad_group_id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(404, "Group not found")
    await db.delete(group)
    return {"ok": True}

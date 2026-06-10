from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_permission
from app.models.models import Group, User, group_elevators
from app.schemas.schemas import GroupCreate, GroupOut

router = APIRouter(prefix="/api/groups", tags=["groups"])


@router.get("", response_model=list[GroupOut])
async def list_groups(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    result = await db.execute(select(Group).order_by(Group.group_name))
    groups = result.scalars().all()
    out = []
    for g in groups:
        count_result = await db.execute(
            select(func.count()).select_from(group_elevators).where(group_elevators.c.group_id == g.group_id)
        )
        item = GroupOut.model_validate(g)
        item.elevator_count = count_result.scalar() or 0
        out.append(item)
    return out


@router.get("/{group_id}", response_model=GroupOut)
async def get_group(
    group_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    result = await db.execute(select(Group).where(Group.group_id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(404, "Group not found")
    count_result = await db.execute(
        select(func.count()).select_from(group_elevators).where(group_elevators.c.group_id == group_id)
    )
    out = GroupOut.model_validate(group)
    out.elevator_count = count_result.scalar() or 0
    return out


@router.post("", response_model=GroupOut)
async def create_group(
    body: GroupCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    group = Group(**body.model_dump())
    db.add(group)
    await db.flush()
    out = GroupOut.model_validate(group)
    return out

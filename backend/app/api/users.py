from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import hash_password, require_permission, user_permissions
from app.models.models import Role, User
from app.schemas.schemas import UserCreate, UserOut, UserUpdate

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("", response_model=list[UserOut])
async def list_users(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_users"))],
):
    result = await db.execute(select(User).options(selectinload(User.roles).selectinload(Role.permissions)))
    users = result.scalars().all()
    out = []
    for u in users:
        item = UserOut.model_validate(u)
        item.permissions = list(user_permissions(u))
        out.append(item)
    return out


@router.post("", response_model=UserOut)
async def create_user(
    body: UserCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_users"))],
):
    existing = await db.execute(select(User).where(User.username == body.username))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Username already exists")

    user = User(
        username=body.username,
        email=body.email,
        hashed_password=hash_password(body.password),
        full_name=body.full_name,
    )
    if body.role_ids:
        roles = await db.execute(select(Role).where(Role.id.in_(body.role_ids)))
        user.roles = list(roles.scalars().all())
    db.add(user)
    await db.flush()
    await db.refresh(user, ["roles"])
    item = UserOut.model_validate(user)
    item.permissions = list(user_permissions(user))
    return item


@router.patch("/{user_id}", response_model=UserOut)
async def update_user(
    user_id: UUID,
    body: UserUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(require_permission("manage_users"))],
):
    result = await db.execute(
        select(User).options(selectinload(User.roles).selectinload(Role.permissions)).where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    if body.email is not None:
        user.email = body.email
    if body.full_name is not None:
        user.full_name = body.full_name
    if body.is_active is not None:
        user.is_active = body.is_active
    if body.password:
        user.hashed_password = hash_password(body.password)
    if body.role_ids is not None:
        roles = await db.execute(select(Role).where(Role.id.in_(body.role_ids)))
        user.roles = list(roles.scalars().all())
    await db.flush()
    item = UserOut.model_validate(user)
    item.permissions = list(user_permissions(user))
    return item

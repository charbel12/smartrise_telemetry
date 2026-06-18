from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Event, Group, User
from app.schemas.schemas import EventOut, EventQuery, event_to_out

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post("/query", response_model=list[EventOut])
async def query_events(
    body: EventQuery,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    query = (
        select(Event, Group.dad_group_id)
        .outerjoin(Group, Event.group_id == Group.group_id)
        .order_by(Event.time.desc())
    )
    if body.elevator_ids:
        query = query.where(Event.elevator_id.in_(body.elevator_ids))
    if body.group_ids:
        query = query.where(Group.dad_group_id.in_(body.group_ids))
    if body.event_types:
        query = query.where(Event.event_type.in_(body.event_types))
    if body.start_time:
        query = query.where(Event.time >= body.start_time)
    if body.end_time:
        query = query.where(Event.time <= body.end_time)
    query = query.offset((body.page - 1) * body.page_size).limit(body.page_size)
    result = await db.execute(query)
    rows = result.all()
    return [event_to_out(ev, dad_group_id) for ev, dad_group_id in rows]


@router.get("/recent", response_model=list[EventOut])
async def recent_events(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
    limit: int = 50,
    elevator_id: UUID | None = None,
):
    query = (
        select(Event, Group.dad_group_id)
        .outerjoin(Group, Event.group_id == Group.group_id)
        .order_by(Event.time.desc())
        .limit(min(limit, 200))
    )
    if elevator_id:
        query = query.where(Event.elevator_id == elevator_id)
    result = await db.execute(query)
    rows = result.all()
    return [event_to_out(ev, dad_group_id) for ev, dad_group_id in rows]

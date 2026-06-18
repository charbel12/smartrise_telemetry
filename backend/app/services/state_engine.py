import json
import logging
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.models import Elevator, ElevatorData, Event, Group, group_elevators
from app.services.dfw_protocol import decode_uint64, parse_payload
from app.services.ws_manager import ws_manager
from app.core.config import settings

logger = logging.getLogger(__name__)


class StateEngine:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self._prev_states: dict[UUID, dict[str, Any]] = {}

    async def get_group_by_id(self, group_id: UUID) -> Group | None:
        result = await self.session.execute(select(Group).where(Group.group_id == group_id))
        return result.scalar_one_or_none()

    async def get_group_by_dad_group_id(self, dad_group_id: int) -> Group | None:
        result = await self.session.execute(select(Group).where(Group.dad_group_id == dad_group_id))
        return result.scalar_one_or_none()

    async def get_group_by_device_id(self, device_id: str) -> Group | None:
        result = await self.session.execute(select(Group).where(Group.device_id == device_id))
        return result.scalar_one_or_none()

    async def get_elevator_by_car(self, group: Group, car_id: int) -> Elevator | None:
        result = await self.session.execute(
            select(Elevator)
            .options(selectinload(Elevator.groups))
            .where(Elevator.primary_group_id == group.group_id, Elevator.dad_car_id == car_id)
        )
        return result.scalar_one_or_none()

    def _parse_state_value(self, payload: bytes) -> int:
        if payload[:1] in (b"{", b"["):
            data = json.loads(payload)
            if isinstance(data, dict):
                if "state" in data:
                    return int(data["state"])
                if "value" in data:
                    return int(data["value"])
            if isinstance(data, int):
                return data
        return parse_payload(payload)

    async def process_state_packet(self, group_ref: str, payload: bytes) -> dict[str, Any] | None:
        group: Group | None = None
        lookup = "unknown"
        try:
            group_uuid = UUID(group_ref)
            group = await self.get_group_by_id(group_uuid)
            lookup = "uuid"
        except Exception:
            try:
                group = await self.get_group_by_dad_group_id(int(group_ref))
                lookup = "dad_group_id"
            except Exception:
                group = await self.get_group_by_device_id(group_ref)
                lookup = "device_id"

        if not group:
            logger.warning("Unknown group reference: %s", group_ref)
            return None
        if settings.telemetry_debug:
            logger.info(
                "Telemetry group resolved via %s ref=%s -> dad_group_id=%s device_id=%s",
                lookup,
                group_ref,
                group.dad_group_id,
                group.device_id,
            )

        try:
            raw_value = self._parse_state_value(payload)
        except (ValueError, json.JSONDecodeError) as exc:
            logger.error("Failed to parse telemetry payload: %s", exc)
            return None

        telemetry = decode_uint64(raw_value)

        if telemetry.group_id != group.dad_group_id:
            logger.warning(
                "Group ID mismatch: packet=%s db=%s device=%s",
                telemetry.group_id,
                group.dad_group_id,
                group_ref,
            )

        elevator = await self.get_elevator_by_car(group, telemetry.car_id)
        if not elevator:
            logger.warning("Unknown car_id %s in group %s", telemetry.car_id, group.dad_group_id)
            return None
        if settings.telemetry_debug:
            logger.info(
                "Telemetry decoded dad_group_id=%s car_id=%s floor=%s speed=%s -> elevator_id=%s",
                telemetry.group_id,
                telemetry.car_id,
                telemetry.current_landing,
                telemetry.speed,
                str(elevator.elevator_id),
            )

        now = datetime.now(timezone.utc)

        result = await self.session.execute(
            select(ElevatorData).where(ElevatorData.elevator_id == elevator.elevator_id)
        )
        data = result.scalar_one_or_none()
        
        prev = {}
        if data:
            prev = {
                "current_landing": data.current_landing,
                "door_front": data.door_front,
                "door_rear": data.door_rear,
                "safety_faulted": data.safety_faulted,
            }
        else:
            data = ElevatorData(elevator_id=elevator.elevator_id)
            self.session.add(data)

        data.group_id = group.group_id
        data.current_landing = telemetry.current_landing
        data.speed = telemetry.speed
        data.door_front = telemetry.door_front
        data.door_rear = telemetry.door_rear
        data.safety_faulted = telemetry.safety_faulted
        data.is_smartrise = telemetry.is_smartrise
        data.last_update = now
        data.online = True

        events_to_emit: list[tuple[str, str, dict]] = []

        if prev.get("current_landing") is not None and prev["current_landing"] != telemetry.current_landing:
            events_to_emit.append(
                (
                    "FLOOR_CHANGE",
                    f"F{prev['current_landing']}->F{telemetry.current_landing}",
                    {"from": prev["current_landing"], "to": telemetry.current_landing},
                )
            )

        if prev.get("door_front") is not None and prev["door_front"] != telemetry.door_front:
            events_to_emit.append(
                (
                    "DOOR_OPEN_F" if telemetry.door_front else "DOOR_CLOSE_F",
                    "DOOR_FRONT",
                    {"open": telemetry.door_front, "floor": telemetry.current_landing},
                )
            )

        if prev.get("door_rear") is not None and prev["door_rear"] != telemetry.door_rear:
            events_to_emit.append(
                (
                    "DOOR_OPEN_R" if telemetry.door_rear else "DOOR_CLOSE_R",
                    "DOOR_REAR",
                    {"open": telemetry.door_rear, "floor": telemetry.current_landing},
                )
            )

        if telemetry.safety_faulted and not prev.get("safety_faulted"):
            events_to_emit.append(("FAULT", "SAFETY_FAULTED", {"floor": telemetry.current_landing}))

        for event_type, event_code, event_payload in events_to_emit:
            event = Event(
                time=now,
                elevator_id=elevator.elevator_id,
                group_id=group.group_id,
                event_type=event_type,
                event_code=event_code,
                payload=event_payload,
            )
            self.session.add(event)
            await ws_manager.broadcast_event({
                "time": now.isoformat(),
                "elevator_id": str(elevator.elevator_id),
                "group_id": str(group.dad_group_id),
                "event_type": event_type,
                "event_code": event_code,
                "payload": event_payload,
            })

        await self.session.flush()

        state_out = {
            "elevator_id": str(elevator.elevator_id),
            "dad_car_id": elevator.dad_car_id,
            "label": elevator.label,
            "current_landing": telemetry.current_landing,
            "speed": telemetry.speed,
            "door_front": telemetry.door_front,
            "door_rear": telemetry.door_rear,
            "safety_faulted": telemetry.safety_faulted,
            "is_smartrise": telemetry.is_smartrise,
            "last_update": now.isoformat(),
            "online": True,
            "group_id": str(group.dad_group_id),
        }

        self._prev_states[elevator.elevator_id] = state_out
        await ws_manager.broadcast_elevator_update(str(elevator.elevator_id), state_out)
        return state_out

    async def process_heartbeat(self, group_ref: str) -> None:
        group: Group | None = None
        try:
            group_uuid = UUID(group_ref)
            group = await self.get_group_by_id(group_uuid)
        except Exception:
            try:
                group = await self.get_group_by_dad_group_id(int(group_ref))
            except Exception:
                group = await self.get_group_by_device_id(group_ref)

        if not group:
            return

        result = await self.session.execute(
            select(Elevator)
            .join(group_elevators, Elevator.elevator_id == group_elevators.c.elevator_id)
            .where(group_elevators.c.group_id == group.group_id)
        )
        elevators = result.scalars().all()
        now = datetime.now(timezone.utc)

        for elevator in elevators:
            data_result = await self.session.execute(
                select(ElevatorData).where(ElevatorData.elevator_id == elevator.elevator_id)
            )
            data = data_result.scalar_one_or_none()
            if data:
                data.online = True
                data.last_update = now

        await self.session.flush()

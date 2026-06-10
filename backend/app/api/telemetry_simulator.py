import struct

import aiomqtt
from fastapi import APIRouter, Depends
from typing import Annotated

from app.core.config import settings
from app.core.security import require_permission
from app.models.models import User
from app.services.dfw_protocol import encode_uint64

router = APIRouter(prefix="/api/simulator", tags=["simulator"])


@router.post("/publish/{group_device_id}")
async def publish_test_state(
    group_device_id: str,
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
    dad_group_id: int = 1,
    car_id: int = 0,
    floor: int = 0,
    speed: int = 0,
    door_front: bool = False,
    door_rear: bool = False,
    safety_faulted: bool = False,
    is_smartrise: bool = False,
):
    value = encode_uint64(dad_group_id, car_id, floor, speed, door_front, door_rear, safety_faulted, is_smartrise)
    payload = struct.pack("<Q", value)
    async with aiomqtt.Client(hostname=settings.mqtt_broker_host, port=settings.mqtt_broker_port) as client:
        await client.publish(f"telemetry/{group_device_id}/state", payload)
    return {"status": "published", "group_device_id": group_device_id, "uint64": value, "floor": floor}


@router.post("/heartbeat/{group_device_id}")
async def publish_heartbeat(
    group_device_id: str,
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    async with aiomqtt.Client(hostname=settings.mqtt_broker_host, port=settings.mqtt_broker_port) as client:
        await client.publish(f"telemetry/{group_device_id}/heartbeat", b"1")
    return {"status": "heartbeat_sent", "group_device_id": group_device_id}

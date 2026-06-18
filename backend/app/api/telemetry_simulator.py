import struct

import aiomqtt
from fastapi import APIRouter, Depends
from typing import Annotated

from app.core.config import settings
from app.core.security import require_permission, create_access_token
from app.models.models import User
from app.services.dfw_protocol import encode_uint64

router = APIRouter(prefix="/api/simulator", tags=["simulator"])


@router.post("/publish/{group_device_id}")
async def publish_test_state(
    group_id: str,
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
    token = create_access_token({"sub": "mqtt-backend-api"})
    async with aiomqtt.Client(hostname=settings.mqtt_broker_host, port=settings.mqtt_broker_port, username="backend", password=token) as client:
        await client.publish(f"telemetry/{group_id}/state", payload)
    return {"status": "published", "group_id": group_id, "uint64": value, "floor": floor}


@router.post("/heartbeat/{group_device_id}")
async def publish_heartbeat(
    group_id: str,
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    token = create_access_token({"sub": "mqtt-backend-api"})
    async with aiomqtt.Client(hostname=settings.mqtt_broker_host, port=settings.mqtt_broker_port, username="backend", password=token) as client:
        await client.publish(f"telemetry/{group_id}/heartbeat", b"1")
    return {"status": "heartbeat_sent", "group_id": group_id}


from app.schemas.schemas import DadConfigPayload

@router.post("/publish-config")
async def publish_mock_config(
    body: DadConfigPayload,
    _: Annotated[User, Depends(require_permission("manage_elevators"))],
):
    payload_str = body.model_dump_json()
    token = create_access_token({"sub": "mqtt-backend-api"})
    async with aiomqtt.Client(hostname=settings.mqtt_broker_host, port=settings.mqtt_broker_port, username="backend", password=token) as client:
        await client.publish(f"config/{body.group.device_id}/published", payload_str)
    return {"status": "published", "device_id": body.group.device_id}

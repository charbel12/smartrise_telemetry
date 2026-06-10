import asyncio
import json
import logging
from datetime import datetime, timezone

import aiomqtt
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.models import PendingConfig
from app.services.state_engine import StateEngine
from app.services.ws_manager import ws_manager

logger = logging.getLogger(__name__)


class MQTTConsumer:
    def __init__(self) -> None:
        self._task: asyncio.Task | None = None
        self._running = False

    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass

    async def _run(self) -> None:
        while self._running:
            try:
                async with aiomqtt.Client(
                    hostname=settings.mqtt_broker_host,
                    port=settings.mqtt_broker_port,
                ) as client:
                    await client.subscribe("telemetry/+/state")
                    await client.subscribe("telemetry/+/heartbeat")
                    await client.subscribe("config/+/published")
                    logger.info("MQTT consumer connected and subscribed")

                    async for message in client.messages:
                        await self._handle_message(message.topic.value, message.payload)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.error("MQTT connection error: %s, retrying in 5s", exc)
                await asyncio.sleep(5)

    async def _handle_message(self, topic: str, payload: bytes) -> None:
        parts = topic.split("/")
        if len(parts) < 3:
            return

        category, group_device_id, msg_type = parts[0], parts[1], parts[2]

        async with AsyncSessionLocal() as session:
            try:
                if category == "telemetry" and msg_type == "state":
                    engine = StateEngine(session)
                    await engine.process_state_packet(group_device_id, payload)
                    await session.commit()

                elif category == "telemetry" and msg_type == "heartbeat":
                    engine = StateEngine(session)
                    await engine.process_heartbeat(group_device_id)
                    await session.commit()

                elif category == "config" and msg_type == "published":
                    config_data = json.loads(payload)
                    pending = PendingConfig(
                        device_id=group_device_id,
                        config_payload=config_data,
                        received_at=datetime.now(timezone.utc),
                        status="PENDING",
                    )
                    session.add(pending)
                    await session.commit()
                    await ws_manager.broadcast_pending_config({
                        "id": str(pending.id),
                        "device_id": group_device_id,
                        "received_at": pending.received_at.isoformat(),
                    })
            except Exception as exc:
                await session.rollback()
                logger.error("Error processing MQTT message on %s: %s", topic, exc)


mqtt_consumer = MQTTConsumer()

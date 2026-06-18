import asyncio
import json
import logging
from datetime import datetime, timezone

import aiomqtt

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.models import PendingConfig
from app.core.security import create_access_token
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
        print(
            f"[mqtt_consumer] start broker={settings.mqtt_broker_host}:{settings.mqtt_broker_port} "
            f"telemetry_debug={settings.telemetry_debug}"
        )
        logger.info(
            "Starting MQTT consumer (broker=%s:%s telemetry_debug=%s)",
            settings.mqtt_broker_host,
            settings.mqtt_broker_port,
            settings.telemetry_debug,
        )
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
                token = create_access_token({"sub": "mqtt-consumer"})
                print("[mqtt_consumer] connecting to broker...")
                async with aiomqtt.Client(
                    hostname=settings.mqtt_broker_host,
                    port=settings.mqtt_broker_port,
                    username="backend",
                    password=token,
                ) as client:
                    print("[mqtt_consumer] connected; subscribing...")
                    logger.info("MQTT consumer connected, subscribing...")
                    await client.subscribe("telemetry/+/state")
                    await client.subscribe("telemetry/+/heartbeat")
                    await client.subscribe("config/+/published")
                    logger.info("MQTT consumer connected and subscribed")
                    print("[mqtt_consumer] subscribed; waiting for messages")

                    async for message in client.messages:
                        await self._handle_message(message.topic.value, message.payload)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.exception("MQTT consumer loop error, retrying in 5s: %s", exc)
                print(f"[mqtt_consumer] loop error: {exc!r} (retrying in 5s)")
                await asyncio.sleep(5)

    async def _handle_message(self, topic: str, payload: bytes) -> None:
        parts = topic.split("/")
        if len(parts) < 3:
            return

        category, group_ref, msg_type = parts[0], parts[1], parts[2]
        if settings.telemetry_debug:
            logger.info("MQTT rx topic=%s group_ref=%s type=%s bytes=%s", topic, group_ref, msg_type, len(payload))

        async with AsyncSessionLocal() as session:
            try:
                if category == "telemetry" and msg_type == "state":
                    engine = StateEngine(session)
                    await engine.process_state_packet(group_ref, payload)
                    await session.commit()

                elif category == "telemetry" and msg_type == "heartbeat":
                    engine = StateEngine(session)
                    await engine.process_heartbeat(group_ref)
                    await session.commit()

            except Exception as exc:
                await session.rollback()
                logger.error("Error processing MQTT message on %s: %s", topic, exc)


mqtt_consumer = MQTTConsumer()

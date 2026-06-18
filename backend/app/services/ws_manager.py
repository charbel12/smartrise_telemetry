import asyncio
import json
import logging
from collections import defaultdict
from typing import Any

from fastapi import WebSocket

from app.core.config import settings

logger = logging.getLogger(__name__)


class WebSocketManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, channel: str = "dashboard") -> None:
        await websocket.accept()
        async with self._lock:
            self._connections[channel].add(websocket)

    async def disconnect(self, websocket: WebSocket, channel: str = "dashboard") -> None:
        async with self._lock:
            self._connections[channel].discard(websocket)
            for ch, conns in list(self._connections.items()):
                if websocket in conns:
                    conns.discard(websocket)
                if not conns:
                    del self._connections[ch]

    async def broadcast(self, message: dict[str, Any], channel: str = "dashboard") -> None:
        payload = json.dumps(message, default=str)
        async with self._lock:
            targets = list(self._connections.get(channel, set()))
            global_targets = list(self._connections.get("global", set()))
            all_targets = set(targets + global_targets)

        dead: list[tuple[WebSocket, str]] = []
        for ws in all_targets:
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append((ws, channel))

        for ws, ch in dead:
            await self.disconnect(ws, ch)

    async def broadcast_elevator_update(self, elevator_id: str, data: dict[str, Any]) -> None:
        await self.broadcast({"type": "elevator_update", "elevator_id": elevator_id, "data": data})
        group_id = data.get("group_id")
        if group_id:
            await self.broadcast(
                {"type": "elevator_update", "elevator_id": elevator_id, "data": data},
                channel=f"group:{group_id}",
            )
        await self.broadcast(
            {"type": "elevator_update", "elevator_id": elevator_id, "data": data},
            channel=f"elevator:{elevator_id}",
        )
        if settings.telemetry_debug:
            logger.info("WS broadcast elevator_update elevator_id=%s group_id=%s", elevator_id, group_id)

    async def broadcast_event(self, event: dict[str, Any]) -> None:
        await self.broadcast({"type": "event", "event": event})

    async def broadcast_pending_config(self, config: dict[str, Any]) -> None:
        await self.broadcast({"type": "pending_config", "config": config})


ws_manager = WebSocketManager()

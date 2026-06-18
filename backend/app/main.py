import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
import traceback

from app.api import auth, elevators, events, groups, telemetry_simulator, users
from app.core.config import settings
from app.core.database import Base, engine
from app.services.mqtt_consumer import mqtt_consumer
from app.services.ws_manager import ws_manager
from app.seed import seed_database

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


async def setup_timescale():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        try:
            await conn.execute(text(
                "SELECT create_hypertable('events', 'time', if_not_exists => TRUE, migrate_data => TRUE)"
            ))
        except Exception:
            pass
        await conn.execute(text(
            "CREATE INDEX IF NOT EXISTS idx_events_elevator_time ON events (elevator_id, time DESC)"
        ))
        await conn.execute(text(
            "CREATE INDEX IF NOT EXISTS idx_events_type_time ON events (event_type, time DESC)"
        ))
        await conn.execute(text(
            "CREATE INDEX IF NOT EXISTS idx_elevator_data_online ON elevator_data (online, last_update DESC)"
        ))
        await conn.execute(text(
            "CREATE INDEX IF NOT EXISTS idx_elevator_data_fault ON elevator_data (safety_faulted) WHERE safety_faulted = true"
        ))
        await conn.execute(text(
            "CREATE INDEX IF NOT EXISTS idx_groups_device_id ON groups (device_id)"
        ))
        await conn.execute(text(
            "CREATE INDEX IF NOT EXISTS idx_elevators_car_group ON elevators (primary_group_id, dad_car_id)"
        ))


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("[lifespan] starting up")
    await setup_timescale()
    await seed_database()
    print(f"[lifespan] TELEMETRY_DEBUG={settings.telemetry_debug}")
    await mqtt_consumer.start()
    logger.info("Application started")
    yield
    await mqtt_consumer.stop()
    await engine.dispose()


app = FastAPI(title="Telemetry Monitor API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex="https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(groups.router)
app.include_router(elevators.router)
app.include_router(events.router)
app.include_router(users.router)
app.include_router(telemetry_simulator.router)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled Exception on {request.method} {request.url.path}: {exc}")
    logger.error(traceback.format_exc())
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected internal server error occurred."},
    )


@app.get("/health")
async def health():
    return {"status": "ok"}


from app.core.security import decode_token

@app.websocket("/ws/{channel}")
async def websocket_endpoint(
    websocket: WebSocket,
    channel: str = "dashboard",
    token: str | None = None,
):
    if not token:
        await websocket.close(code=1008)
        return
    try:
        decode_token(token)
    except Exception:
        await websocket.close(code=1008)
        return

    await ws_manager.connect(websocket, channel)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket, channel)


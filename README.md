# Telemetry Monitor

Local-only elevator telemetry and monitoring platform using the **DFW 34-bit uint64 protocol**.

## Architecture

- **Mosquitto** — MQTT broker (per-group topics)
- **PostgreSQL + TimescaleDB** — config + time-series events
- **FastAPI** — REST, JWT auth, WebSocket, MQTT consumer
- **React + Three.js** — 3D building dashboard

## Identity Model

- **Group** = building / Raspberry Pi gateway (`device_id` on MQTT topic)
- **Elevator** = car, matched by **`dad_car_id`** within the group

## Quick Start

```bash
docker compose up --build
```

If upgrading from an older schema, reset the database volume:

```bash
docker compose down -v && docker compose up --build
```

| Service  | URL |
|----------|-----|
| Frontend | http://localhost:5173 |
| API Docs | http://localhost:8000/docs |

**Login:** `admin` / `admin123`

## MQTT Protocol

**Topics (per group / gateway):**

| Topic | Payload |
|-------|---------|
| `telemetry/{group.device_id}/state` | uint64 little-endian (34 bits used) |
| `telemetry/{group.device_id}/heartbeat` | any |
| `config/{group.device_id}/published` | JSON config (see below) |

**Bit layout (bit 0 = LSB):**

| Bits | Field |
|------|--------|
| 0–9 | Group ID |
| 10–12 | Car ID |
| 13–19 | Current landing |
| 20–29 | Speed (display value) |
| 30 | Door front open |
| 31 | Door rear open |
| 32 | Safety faulted |
| 33 | is_smartrise |

## Config JSON

```json
{
  "group": {
    "id": 4,
    "device_id": "gw-terminal-1",
    "name": "Terminal 1",
    "description": "...",
    "number_of_cars": 3,
    "number_of_floors": 20,
    "is_smartrise": true,
    "ip_address": "192.168.1.1"
  },
  "cars": [
    {
      "id": 0,
      "name": "Car A",
      "group_landing_offset": 0,
      "bottom_position": 0,
      "floor_height": 20,
      "front_labels": ["G-F", "1-F", "..."],
      "rear_labels": ["G-R", "1-R", "..."]
    }
  ]
}
```

## Simulator

```bash
cd simulator && pip install -r requirements.txt
python mqtt_simulator.py --broker localhost
```

Simulates all seeded groups with uint64 telemetry and publishes a sample config after 30s.

## Default Users

| Username | Password | Role |
|----------|----------|------|
| admin | admin123 | Super Admin |
| tech | tech123 | Technician |
| viewer | viewer123 | Viewer |

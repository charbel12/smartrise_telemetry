"""
MQTT Mock Test Client - DFW uint64 protocol, per-group topics.
Dynamically fetches active groups and elevators from the API, and supports live config syncing.

Usage:
    python mqtt_simulator.py --broker localhost --port 1883 --api http://localhost:8000
"""

import argparse
import asyncio
import json
import random
import signal
import struct
import urllib.request
import urllib.error
from dataclasses import dataclass, field
import aiomqtt

# Protocol encoder import (from local dir)
from dfw_protocol import encode_uint64

@dataclass
class CarState:
    car_id: int
    label: str
    max_floor: int
    dad_group_id: int
    device_id: str
    group_id: str
    is_smartrise: bool
    floor: int = 0
    speed: int = 0
    door_front: bool = False
    door_rear: bool = False
    fault: bool = False
    target_floor: int | None = None
    door_phase: int = 0


def api_request(url, data=None, token=None, method="GET"):
    req = urllib.request.Request(url, method=method)
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    if data:
        body = json.dumps(data).encode("utf-8")
        req.add_header("Content-Type", "application/json")
    else:
        body = None
    with urllib.request.urlopen(req, data=body, timeout=5) as response:
        return json.loads(response.read().decode("utf-8"))


class DynamicSimulator:
    def __init__(self, broker: str, port: int, api_url: str):
        self.broker = broker
        self.port = port
        self.api_url = api_url.rstrip("/")
        self.token = None
        self.car_states: dict[str, CarState] = {}  # Key: "device_id:car_id"
        self.running = True

    async def login(self) -> str:
        # Log in as the seeded technician user
        res = await asyncio.to_thread(
            api_request,
            f"{self.api_url}/api/auth/login/json",
            data={"username": "tech", "password": "tech123"},
            method="POST"
        )
        return res["access_token"]

    async def sync_loop(self):
        print("  [Simulator] Starting dynamic API synchronization task...")
        while self.running:
            try:
                # 1. Fetch groups and elevators
                groups = await asyncio.to_thread(api_request, f"{self.api_url}/api/groups", token=self.token)
                elevators = await asyncio.to_thread(api_request, f"{self.api_url}/api/elevators", token=self.token)

                # 2. Map elevators to their primary groups
                elevs_by_group = {}
                for e in elevators:
                    for gid in e.get("group_ids", []):
                        elevs_by_group.setdefault(gid, []).append(e)

                # 3. Synchronize states
                seen_keys = set()
                for g in groups:
                    gid = g["group_id"]
                    device_id = g["device_id"]
                    dad_group_id = gid
                    is_smartrise = g["is_smartrise"]
                    num_floors = g["num_floors"]

                    group_elevs = elevs_by_group.get(gid, [])
                    for e in group_elevs:
                        car_id = e["dad_car_id"]
                        key = f"{device_id}:{car_id}"
                        seen_keys.add(key)

                        if key not in self.car_states:
                            print(f"  [Simulator] Dynamically registering {device_id} Car {car_id} ({e['label']})")
                            self.car_states[key] = CarState(
                                car_id=car_id,
                                label=e["label"],
                                max_floor=num_floors - 1,
                                dad_group_id=dad_group_id,
                                device_id=device_id,
                                group_id=gid,
                                is_smartrise=is_smartrise,
                                floor=random.randint(0, num_floors - 1),
                            )
                        else:
                            # Update config parameters in case they changed on the server
                            state = self.car_states[key]
                            state.label = e["label"]
                            state.max_floor = num_floors - 1
                            state.is_smartrise = is_smartrise
                            state.group_id = gid

                # 4. Remove deleted elevators
                for key in list(self.car_states.keys()):
                    if key not in seen_keys:
                        print(f"  [Simulator] Deregistering deleted elevator: {key}")
                        del self.car_states[key]

            except Exception as e:
                print(f"[WARNING] [Simulator] API Sync Warning: {e}")
                # If token expired or unauthorized, try to re-login
                try:
                    self.token = await self.login()
                except Exception:
                    pass

            await asyncio.sleep(15)  # Poll for updates every 15s

    def load_fallback_groups(self):
        # Fallback hardcoded list if server API is unreachable
        print("  [Simulator] API unavailable. Deploying offline fallback buildings.")
        fallback_groups = [
            {
                "group_id": 1, "device_id": "gw-north-tower", "is_smartrise": False, "max_floor": 11,
                "cars": [{"car_id": 0, "label": "NT-A1"}, {"car_id": 1, "label": "NT-A2"}, {"car_id": 2, "label": "NT-B1"}]
            },
            {
                "group_id": 2, "device_id": "gw-south-tower", "is_smartrise": False, "max_floor": 9,
                "cars": [{"car_id": 0, "label": "ST-A1"}, {"car_id": 1, "label": "ST-A2"}]
            }
        ]
        for g in fallback_groups:
            for car in g["cars"]:
                key = f"{g['device_id']}:{car['car_id']}"
                self.car_states[key] = CarState(
                    car_id=car["car_id"],
                    label=car["label"],
                    max_floor=g["max_floor"],
                    # New API uses numeric group_id; fallback entries keep dad_group_id for readability
                    dad_group_id=g.get("group_id") or g["dad_group_id"],
                    device_id=g["device_id"],
                    group_id=g["group_id"],
                    is_smartrise=g["is_smartrise"],
                    floor=random.randint(0, g["max_floor"]),
                )

    async def publish_state(self, client: aiomqtt.Client, state: CarState):
        value = encode_uint64(
            state.dad_group_id,
            state.car_id,
            state.floor,
            state.speed,
            state.door_front,
            state.door_rear,
            state.fault,
            state.is_smartrise,
        )
        payload = struct.pack("<Q", value)
        await client.publish(f"telemetry/{state.dad_group_id}/state", payload)

    async def publish_heartbeats(self, client: aiomqtt.Client):
        seen: set[str] = set()
        for state in self.car_states.values():
            key = str(state.dad_group_id)
            if key not in seen:
                await client.publish(f"telemetry/{state.dad_group_id}/heartbeat", b"1")
                seen.add(key)

    def tick_car(self, state: CarState):
        if state.fault:
            state.speed = 0
            if random.random() < 0.05:
                state.fault = False
            return

        if random.random() < 0.002:
            state.fault = True
            state.speed = 0
            return

        if state.door_phase > 0:
            state.speed = 0
            if state.door_phase == 1:
                state.door_front = True
                state.door_rear = True
                state.door_phase = 2
            elif state.door_phase == 2:
                state.door_front = False
                state.door_rear = False
                state.door_phase = 0
                state.target_floor = None
            return

        if state.target_floor is not None and state.floor != state.target_floor:
            state.speed = random.randint(100, 400)
            if state.floor < state.target_floor:
                state.floor += 1
            else:
                state.floor -= 1
            return

        state.speed = 0
        if state.target_floor is None and random.random() < 0.12:
            target = random.randint(0, state.max_floor)
            while target == state.floor:
                target = random.randint(0, state.max_floor)
            state.target_floor = target
        elif state.target_floor is not None and state.floor == state.target_floor:
            state.door_phase = 1

    async def run(self):
        print(f"Connecting to MQTT broker at {self.broker}:{self.port}")
        print(f"Server API Endpoint: {self.api_url}")
        
        try:
            self.token = await self.login()
            print("  [Simulator] Logged in to server API successfully.")
        except Exception as e:
            print(f"[WARNING] API Login Failed: {e}. Starting with offline fallback configs.")
            self.load_fallback_groups()

        if self.token:
            asyncio.create_task(self.sync_loop())

        while self.running:
            try:
                # Mosquitto requires JWT (password) to authorize CONNECT
                async with aiomqtt.Client(hostname=self.broker, port=self.port, username="tech", password=self.token or "") as client:
                    print("  [Simulator] Connected to MQTT broker.")
                    tick = 0
                    while self.running:
                        # Copy values to list to avoid runtime mutation errors during sync updates
                        active_cars = list(self.car_states.values())
                        for state in active_cars:
                            self.tick_car(state)
                            await self.publish_state(client, state)

                        if tick % 10 == 0:
                            await self.publish_heartbeats(client)

                        tick += 1
                        await asyncio.sleep(1.0)
            except asyncio.CancelledError:
                break
            except Exception as e:
                print(f"[WARNING] [Simulator] MQTT connection error: {e}. Retrying in 5 seconds...")
                await asyncio.sleep(5)

    def stop(self):
        self.running = False


async def main():
    parser = argparse.ArgumentParser(description="DFW MQTT Dynamic Elevator Simulator")
    parser.add_argument("--broker", default="localhost")
    parser.add_argument("--port", type=int, default=1883)
    parser.add_argument("--api", default="http://localhost:8000")
    args = parser.parse_args()

    sim = DynamicSimulator(broker=args.broker, port=args.port, api_url=args.api)
    
    loop = asyncio.get_event_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, sim.stop)
        except NotImplementedError:
            # Handles Windows event loop limitations
            pass

    try:
        await sim.run()
    except KeyboardInterrupt:
        pass
    print("\nSimulator stopped.")


if __name__ == "__main__":
    asyncio.run(main())

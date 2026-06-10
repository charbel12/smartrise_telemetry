#!/usr/bin/env python3
"""
MQTT Mock Test Client — DFW uint64 protocol, per-group topics.

Usage:
    pip install aiomqtt
    python mqtt_simulator.py --broker localhost --port 1883
"""

import argparse
import asyncio
import json
import random
import signal
import struct
from dataclasses import dataclass, field

import aiomqtt

from dfw_protocol import encode_uint64

GROUPS = [
    {
        "dad_group_id": 1,
        "device_id": "gw-north-tower",
        "is_smartrise": False,
        "max_floor": 11,
        "cars": [
            {"car_id": 0, "label": "NT-A1"},
            {"car_id": 1, "label": "NT-A2"},
            {"car_id": 2, "label": "NT-B1"},
        ],
    },
    {
        "dad_group_id": 2,
        "device_id": "gw-south-tower",
        "is_smartrise": False,
        "max_floor": 9,
        "cars": [
            {"car_id": 0, "label": "ST-A1"},
            {"car_id": 1, "label": "ST-A2"},
        ],
    },
    {
        "dad_group_id": 3,
        "device_id": "gw-east-wing",
        "is_smartrise": False,
        "max_floor": 7,
        "cars": [
            {"car_id": 0, "label": "EW-1"},
            {"car_id": 1, "label": "EW-2"},
            {"car_id": 2, "label": "EW-3"},
        ],
    },
    {
        "dad_group_id": 4,
        "device_id": "gw-central-plaza",
        "is_smartrise": True,
        "max_floor": 14,
        "cars": [
            {"car_id": 0, "label": "CP-Express"},
            {"car_id": 1, "label": "CP-Service"},
            {"car_id": 2, "label": "CP-Freight"},
            {"car_id": 3, "label": "CP-Passenger"},
        ],
    },
]


@dataclass
class CarState:
    car_id: int
    label: str
    max_floor: int
    dad_group_id: int
    device_id: str
    is_smartrise: bool
    floor: int = 0
    speed: int = 0
    door_front: bool = False
    door_rear: bool = False
    fault: bool = False
    target_floor: int | None = None
    door_phase: int = 0


@dataclass
class Simulator:
    broker: str
    port: int
    cars: list[CarState] = field(default_factory=list)
    running: bool = True

    def __post_init__(self):
        for group in GROUPS:
            for car in group["cars"]:
                self.cars.append(
                    CarState(
                        car_id=car["car_id"],
                        label=car["label"],
                        max_floor=group["max_floor"],
                        dad_group_id=group["dad_group_id"],
                        device_id=group["device_id"],
                        is_smartrise=group["is_smartrise"],
                        floor=random.randint(0, group["max_floor"]),
                    )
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
        await client.publish(f"telemetry/{state.device_id}/state", payload)

    async def publish_heartbeats(self, client: aiomqtt.Client):
        seen: set[str] = set()
        for state in self.cars:
            if state.device_id not in seen:
                await client.publish(f"telemetry/{state.device_id}/heartbeat", b"1")
                seen.add(state.device_id)

    async def publish_sample_config(self, client: aiomqtt.Client):
        config = {
            "group": {
                "id": 1,
                "device_id": "gw-north-tower",
                "name": "North Tower (Updated)",
                "description": "Terminal building — config sync test",
                "number_of_cars": 3,
                "number_of_floors": 12,
                "is_smartrise": False,
                "ip_address": "192.168.1.10",
            },
            "cars": [
                {
                    "id": 0,
                    "name": "NT-A1",
                    "group_landing_offset": 0,
                    "bottom_position": 0,
                    "floor_height": 3.2,
                    "front_labels": ["G-F"] + [f"{i}-F" for i in range(1, 12)],
                    "rear_labels": ["G-R"] + [f"{i}-R" for i in range(1, 12)],
                },
                {
                    "id": 1,
                    "name": "NT-A2",
                    "group_landing_offset": 0,
                    "bottom_position": 0,
                    "floor_height": 3.2,
                    "front_labels": ["G-F"] + [f"{i}-F" for i in range(1, 12)],
                    "rear_labels": ["G-R"] + [f"{i}-R" for i in range(1, 12)],
                },
                {
                    "id": 2,
                    "name": "NT-B1",
                    "group_landing_offset": 0,
                    "bottom_position": 0,
                    "floor_height": 3.2,
                    "front_labels": ["G-F"] + [f"{i}-F" for i in range(1, 12)],
                    "rear_labels": ["G-R"] + [f"{i}-R" for i in range(1, 12)],
                },
            ],
        }
        await client.publish("config/gw-north-tower/published", json.dumps(config))
        print("  [CONFIG] Published sample pending config for gw-north-tower")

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
        print(f"Simulating {len(self.cars)} cars across {len(GROUPS)} groups (uint64 / per-group topics)")
        print("Press Ctrl+C to stop\n")

        async with aiomqtt.Client(hostname=self.broker, port=self.port) as client:
            tick = 0
            while self.running:
                for state in self.cars:
                    self.tick_car(state)
                    await self.publish_state(client, state)

                if tick % 10 == 0:
                    await self.publish_heartbeats(client)

                if tick == 30:
                    await self.publish_sample_config(client)

                tick += 1
                await asyncio.sleep(1.0)

    def stop(self):
        self.running = False


async def main():
    parser = argparse.ArgumentParser(description="DFW MQTT Elevator Simulator")
    parser.add_argument("--broker", default="localhost")
    parser.add_argument("--port", type=int, default=1883)
    args = parser.parse_args()

    sim = Simulator(broker=args.broker, port=args.port)
    loop = asyncio.get_event_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, sim.stop)

    try:
        await sim.run()
    except KeyboardInterrupt:
        pass
    print("\nSimulator stopped.")


if __name__ == "__main__":
    asyncio.run(main())

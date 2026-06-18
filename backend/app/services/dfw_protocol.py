"""DFW 34-bit telemetry protocol packed into uint64 (bit 0 = LSB = start of Group ID)."""

from dataclasses import dataclass


@dataclass(frozen=True)
class DfwTelemetry:
    group_id: int
    car_id: int
    current_landing: int
    speed: int
    door_front: bool
    door_rear: bool
    safety_faulted: bool
    is_smartrise: bool


def decode_uint64(value: int) -> DfwTelemetry:
    value &= (1 << 34) - 1
    return DfwTelemetry(
        group_id=value & 0x3FF,
        car_id=(value >> 10) & 0x7,
        current_landing=(value >> 13) & 0x7F,
        speed=(value >> 20) & 0x3FF,
        door_front=bool((value >> 30) & 1),
        door_rear=bool((value >> 31) & 1),
        safety_faulted=bool((value >> 32) & 1),
        is_smartrise=bool((value >> 33) & 1),
    )


def encode_uint64(
    group_id: int,
    car_id: int,
    current_landing: int,
    speed: int,
    door_front: bool,
    door_rear: bool,
    safety_faulted: bool,
    is_smartrise: bool,
) -> int:
    value = 0
    value |= group_id & 0x3FF
    value |= (car_id & 0x7) << 10
    value |= (current_landing & 0x7F) << 13
    value |= (speed & 0x3FF) << 20
    if door_front:
        value |= 1 << 30
    if door_rear:
        value |= 1 << 31
    if safety_faulted:
        value |= 1 << 32
    if is_smartrise:
        value |= 1 << 33
    return value


def parse_payload(payload: bytes) -> int:
    if len(payload) >= 8:
        return int.from_bytes(payload[:8], byteorder="little")
    if len(payload) >= 5:
        padded = payload[:5].ljust(8, b"\x00")
        return int.from_bytes(padded, byteorder="little")
    raise ValueError(f"Payload too short: {len(payload)} bytes, expected uint64 (8 bytes)")

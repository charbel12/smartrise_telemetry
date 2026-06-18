"""DFW 34-bit telemetry protocol — shared with backend."""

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

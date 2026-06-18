from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


def _normalize_and_validate_device_id(value: str) -> str:
    v = (value or "").strip().lower()
    if not v:
        raise ValueError("device_id is required")
    if len(v) > 64:
        raise ValueError("device_id must be at most 64 characters")
    # MQTT topic level safety: these characters break routing/wildcards or parsing
    for ch in ("/", "+", "#"):
        if ch in v:
            raise ValueError("device_id must not contain '/', '+', or '#'")
    return v


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    username: str
    password: str


class PermissionOut(BaseModel):
    name: str
    description: str | None = None

    model_config = {"from_attributes": True}


class RoleOut(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    permissions: list[PermissionOut] = []

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: UUID
    username: str
    email: str
    full_name: str | None = None
    is_active: bool
    roles: list[RoleOut] = []
    permissions: list[str] = []

    model_config = {"from_attributes": True}


class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str
    full_name: str | None = None
    role_ids: list[UUID] = []


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    full_name: str | None = None
    is_active: bool | None = None
    role_ids: list[UUID] | None = None
    password: str | None = None


class GroupOut(BaseModel):
    group_id: int
    device_id: str
    group_name: str
    is_smartrise: bool
    description: str | None = None
    ip_address: str | None = None
    num_floors: int
    number_of_cars: int
    elevator_count: int = 0
    online_count: int = 0
    fault_count: int = 0


def group_to_out(
    group,
    *,
    elevator_count: int = 0,
    online_count: int = 0,
    fault_count: int = 0,
) -> GroupOut:
    return GroupOut(
        group_id=group.dad_group_id,
        device_id=group.device_id,
        group_name=group.group_name,
        is_smartrise=group.is_smartrise,
        description=group.description,
        ip_address=group.ip_address,
        num_floors=group.num_floors,
        number_of_cars=group.number_of_cars,
        elevator_count=elevator_count,
        online_count=online_count,
        fault_count=fault_count,
    )


class GroupCreate(BaseModel):
    dad_group_id: int | None = None
    device_id: str
    group_name: str
    is_smartrise: bool = False
    description: str | None = None
    ip_address: str | None = None
    num_floors: int = 10
    number_of_cars: int = 1

    @field_validator("device_id")
    @classmethod
    def normalize_device_id(cls, v: str) -> str:
        return _normalize_and_validate_device_id(v)


class GroupUpdate(BaseModel):
    device_id: str | None = None
    group_name: str | None = None
    is_smartrise: bool | None = None
    description: str | None = None
    ip_address: str | None = None
    num_floors: int | None = None
    number_of_cars: int | None = None

    @field_validator("device_id")
    @classmethod
    def normalize_device_id(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _normalize_and_validate_device_id(v)


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


class ElevatorFloorConfigOut(BaseModel):
    floor_index: int
    front_label: str
    rear_label: str

    model_config = {"from_attributes": True}


class ElevatorDataOut(BaseModel):
    current_landing: int
    speed: int
    door_front: bool
    door_rear: bool
    safety_faulted: bool
    is_smartrise: bool
    last_update: datetime
    online: bool

    model_config = {"from_attributes": True}


class ElevatorOut(BaseModel):
    elevator_id: UUID
    dad_car_id: int
    label: str
    num_floors: int
    landing_offset: float
    bottom_position: float
    floor_height: float
    group_ids: list[int] = []
    floor_configs: list[ElevatorFloorConfigOut] = []
    data: ElevatorDataOut | None = None

    model_config = {"from_attributes": True}


class ElevatorCreate(BaseModel):
    dad_car_id: int
    label: str
    num_floors: int = 10
    landing_offset: float = 0.0
    bottom_position: float = 0.0
    floor_height: float = 3.0
    group_ids: list[UUID] = []


class ElevatorUpdate(BaseModel):
    label: str | None = None
    num_floors: int | None = None
    landing_offset: float | None = None
    floor_height: float | None = None


class EventOut(BaseModel):
    time: datetime
    elevator_id: UUID
    group_id: int | None = None
    event_type: str
    event_code: str | None = None
    payload: dict = {}


def event_to_out(event, dad_group_id: int | None) -> EventOut:
    return EventOut(
        time=event.time,
        elevator_id=event.elevator_id,
        group_id=dad_group_id,
        event_type=event.event_type,
        event_code=event.event_code,
        payload=event.payload or {},
    )


class EventQuery(BaseModel):
    elevator_ids: list[UUID] | None = None
    group_ids: list[int] | None = None
    event_types: list[str] | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=50, ge=1, le=500)


class PendingConfigOut(BaseModel):
    id: UUID
    device_id: str
    config_payload: dict
    received_at: datetime
    status: str

    model_config = {"from_attributes": True}


class SyncConfigRequest(BaseModel):
    pending_config_id: UUID
    action: str = Field(pattern="^(apply|reject)$")


class DashboardSummary(BaseModel):
    total_elevators: int
    online_elevators: int
    fault_elevators: int
    idle_elevators: int
    active_elevators: int
    pending_configs: int


class DadConfigGroup(BaseModel):
    id: int | None = Field(default=None, ge=0, le=1023)
    device_id: str
    name: str
    description: str | None = None
    number_of_cars: int = Field(ge=1, le=8)
    number_of_floors: int = Field(ge=1, le=127)
    is_smartrise: bool = False
    ip_address: str | None = None

    @field_validator("device_id")
    @classmethod
    def normalize_device_id(cls, v: str) -> str:
        return _normalize_and_validate_device_id(v)


class DadConfigFloor(BaseModel):
    index: int
    label: str
    openings_front: bool = False
    openings_rear: bool = False


class DadConfigCar(BaseModel):
    id: int = Field(ge=0, le=7)
    name: str
    speed: int = 0
    group_landing_offset: float = 0.0
    bottom_position: float = 0.0
    floor_height: float = 3.0
    has_rear: bool = False
    floor_count: int = 1
    floors: list[DadConfigFloor]


class DadConfigPayload(BaseModel):
    group: DadConfigGroup
    cars: list[DadConfigCar]

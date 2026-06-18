import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

user_roles = Table(
    "user_roles",
    Base.metadata,
    Column("user_id", UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("role_id", UUID(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
)

role_permissions = Table(
    "role_permissions",
    Base.metadata,
    Column("role_id", UUID(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
    Column("permission_id", UUID(as_uuid=True), ForeignKey("permissions.id", ondelete="CASCADE"), primary_key=True),
)

group_elevators = Table(
    "group_elevators",
    Base.metadata,
    Column("group_id", UUID(as_uuid=True), ForeignKey("groups.group_id", ondelete="CASCADE"), primary_key=True),
    Column("elevator_id", UUID(as_uuid=True), ForeignKey("elevators.elevator_id", ondelete="CASCADE"), primary_key=True),
)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str | None] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    roles: Mapped[list["Role"]] = relationship(secondary=user_roles, back_populates="users")


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    description: Mapped[str | None] = mapped_column(String(255))

    users: Mapped[list[User]] = relationship(secondary=user_roles, back_populates="roles")
    permissions: Mapped[list["Permission"]] = relationship(secondary=role_permissions, back_populates="roles")


class Permission(Base):
    __tablename__ = "permissions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    description: Mapped[str | None] = mapped_column(String(255))

    roles: Mapped[list[Role]] = relationship(secondary=role_permissions, back_populates="permissions")


class Group(Base):
    __tablename__ = "groups"

    group_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dad_group_id: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    device_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    group_name: Mapped[str] = mapped_column(String(128), index=True)
    is_smartrise: Mapped[bool] = mapped_column(Boolean, default=False)
    description: Mapped[str | None] = mapped_column(Text)
    ip_address: Mapped[str | None] = mapped_column(String(64))
    num_floors: Mapped[int] = mapped_column(Integer, default=10)
    number_of_cars: Mapped[int] = mapped_column(Integer, default=1)

    elevators: Mapped[list["Elevator"]] = relationship(secondary=group_elevators, back_populates="groups")


class Elevator(Base):
    __tablename__ = "elevators"
    __table_args__ = (UniqueConstraint("dad_car_id", "primary_group_id", name="uq_car_per_group"),)

    elevator_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dad_car_id: Mapped[int] = mapped_column(Integer, index=True)
    primary_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("groups.group_id", ondelete="CASCADE"), index=True
    )
    label: Mapped[str] = mapped_column(String(64), index=True)
    num_floors: Mapped[int] = mapped_column(Integer, default=10)
    landing_offset: Mapped[float] = mapped_column(Float, default=0.0)
    bottom_position: Mapped[float] = mapped_column(Float, default=0.0)
    floor_height: Mapped[float] = mapped_column(Float, default=3.0)
    speed: Mapped[int] = mapped_column(Integer, default=0)
    has_rear: Mapped[bool] = mapped_column(Boolean, default=False)

    groups: Mapped[list[Group]] = relationship(secondary=group_elevators, back_populates="elevators")
    floor_configs: Mapped[list["ElevatorFloorConfig"]] = relationship(back_populates="elevator", cascade="all, delete-orphan")
    data: Mapped["ElevatorData | None"] = relationship(back_populates="elevator", uselist=False, cascade="all, delete-orphan")


class ElevatorFloorConfig(Base):
    __tablename__ = "elevator_floor_config"
    __table_args__ = (UniqueConstraint("elevator_id", "floor_index"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    elevator_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("elevators.elevator_id", ondelete="CASCADE"))
    floor_index: Mapped[int] = mapped_column(Integer)
    label: Mapped[str] = mapped_column(String(32), default="")
    openings_front: Mapped[bool] = mapped_column(Boolean, default=False)
    openings_rear: Mapped[bool] = mapped_column(Boolean, default=False)

    elevator: Mapped[Elevator] = relationship(back_populates="floor_configs")

    @property
    def front_label(self) -> str:
        return f"{self.label}-F" if self.openings_front else ""

    @property
    def rear_label(self) -> str:
        return f"{self.label}-R" if self.openings_rear else ""


class ElevatorData(Base):
    __tablename__ = "elevator_data"

    elevator_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("elevators.elevator_id", ondelete="CASCADE"), primary_key=True
    )
    group_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("groups.group_id", ondelete="SET NULL"))
    current_landing: Mapped[int] = mapped_column(Integer, default=0)
    speed: Mapped[int] = mapped_column(Integer, default=0)
    door_front: Mapped[bool] = mapped_column(Boolean, default=False)
    door_rear: Mapped[bool] = mapped_column(Boolean, default=False)
    safety_faulted: Mapped[bool] = mapped_column(Boolean, default=False)
    is_smartrise: Mapped[bool] = mapped_column(Boolean, default=False)
    last_update: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    online: Mapped[bool] = mapped_column(Boolean, default=False)

    elevator: Mapped[Elevator] = relationship(back_populates="data")


class Event(Base):
    __tablename__ = "events"

    time: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True, default=lambda: datetime.now(timezone.utc))
    elevator_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("elevators.elevator_id", ondelete="CASCADE"), primary_key=True
    )
    group_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("groups.group_id", ondelete="SET NULL"))
    event_type: Mapped[str] = mapped_column(String(32), index=True)
    event_code: Mapped[str | None] = mapped_column(String(64))
    payload: Mapped[dict] = mapped_column(JSONB, default=dict)


class PendingConfig(Base):
    __tablename__ = "pending_configs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    config_payload: Mapped[dict] = mapped_column(JSONB)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    status: Mapped[str] = mapped_column(String(16), default="PENDING", index=True)

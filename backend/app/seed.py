import logging

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.config import settings
from app.core.security import hash_password
from app.models.models import (
    Elevator,
    ElevatorData,
    ElevatorFloorConfig,
    Group,
    Permission,
    Role,
    User,
)

logger = logging.getLogger(__name__)

PERMISSIONS = [
    ("view_dashboard", "View dashboard"),
    ("view_elevators", "View elevators"),
    ("manage_elevators", "Manage elevators and configs"),
    ("manage_users", "Manage users and roles"),
    ("view_events", "View event timeline"),
]

ROLES = {
    "Super Admin": list(p[0] for p in PERMISSIONS),
    "Admin": ["view_dashboard", "view_elevators", "manage_elevators", "view_events", "manage_users"],
    "Technician": ["view_dashboard", "view_elevators", "manage_elevators", "view_events"],
    "Viewer": ["view_dashboard", "view_elevators", "view_events"],
}

BUILDINGS = [
    {
        "dad_group_id": 1,
        "device_id": "gw-north-tower",
        "name": "North Tower",
        "ip_address": "192.168.1.10",
        "num_floors": 12,
        "is_smartrise": False,
        "cars": [
            {"id": 0, "name": "NT-A1"},
            {"id": 1, "name": "NT-A2"},
            {"id": 2, "name": "NT-B1"},
        ],
    },
    {
        "dad_group_id": 2,
        "device_id": "gw-south-tower",
        "name": "South Tower",
        "ip_address": "192.168.1.20",
        "num_floors": 10,
        "is_smartrise": False,
        "cars": [
            {"id": 0, "name": "ST-A1"},
            {"id": 1, "name": "ST-A2"},
        ],
    },
    {
        "dad_group_id": 3,
        "device_id": "gw-east-wing",
        "name": "East Wing",
        "ip_address": "192.168.1.30",
        "num_floors": 8,
        "is_smartrise": False,
        "cars": [
            {"id": 0, "name": "EW-1"},
            {"id": 1, "name": "EW-2"},
            {"id": 2, "name": "EW-3"},
        ],
    },
    {
        "dad_group_id": 4,
        "device_id": "gw-central-plaza",
        "name": "Central Plaza",
        "ip_address": "192.168.1.40",
        "num_floors": 15,
        "is_smartrise": True,
        "cars": [
            {"id": 0, "name": "CP-Express"},
            {"id": 1, "name": "CP-Service"},
            {"id": 2, "name": "CP-Freight"},
            {"id": 3, "name": "CP-Passenger"},
        ],
    },
]


def _floor_labels(num_floors: int) -> tuple[list[str], list[str]]:
    front, rear = [], []
    for i in range(num_floors):
        label = "G" if i == 0 else ("R" if i == num_floors - 1 else str(i))
        front.append(f"{label}-F")
        rear.append(f"{label}-R")
    return front, rear


async def seed_database():
    async with AsyncSessionLocal() as session:
        existing = await session.execute(select(User).where(User.username == "admin"))
        if existing.scalar_one_or_none():
            return

        perm_map: dict[str, Permission] = {}
        for name, desc in PERMISSIONS:
            p = Permission(name=name, description=desc)
            session.add(p)
            perm_map[name] = p
        await session.flush()

        role_map: dict[str, Role] = {}
        for role_name, perm_names in ROLES.items():
            role = Role(name=role_name, description=f"{role_name} role")
            role.permissions = [perm_map[n] for n in perm_names if n in perm_map]
            session.add(role)
            role_map[role_name] = role
        await session.flush()

        session.add(User(
            username="admin",
            email="admin@telemetry.local",
            hashed_password=hash_password("admin123"),
            full_name="System Administrator",
            roles=[role_map["Super Admin"]],
        ))
        session.add(User(
            username=getattr(settings, "tech_username", "tech"),
            email="tech@telemetry.local",
            hashed_password=hash_password(getattr(settings, "tech_password", "tech123")),
            full_name="Field Technician (Client)",
            roles=[role_map["Technician"]],
        ))
        session.add(User(
            username="viewer",
            email="viewer@telemetry.local",
            hashed_password=hash_password("viewer123"),
            full_name="Dashboard Viewer",
            roles=[role_map["Viewer"]],
        ))

        for building in BUILDINGS:
            front_labels, rear_labels = _floor_labels(building["num_floors"])
            group = Group(
                dad_group_id=building["dad_group_id"],
                device_id=building["device_id"],
                group_name=building["name"],
                ip_address=building["ip_address"],
                num_floors=building["num_floors"],
                number_of_cars=len(building["cars"]),
                is_smartrise=building["is_smartrise"],
                description=f"{building['name']} gateway",
            )
            session.add(group)
            await session.flush()

            for car in building["cars"]:
                elevator = Elevator(
                    dad_car_id=car["id"],
                    primary_group_id=group.group_id,
                    label=car["name"],
                    num_floors=building["num_floors"],
                    floor_height=3.2,
                )
                elevator.groups = [group]
                session.add(elevator)
                await session.flush()

                for i in range(building["num_floors"]):
                    label = "G" if i == 0 else ("R" if i == building["num_floors"] - 1 else str(i))
                    session.add(ElevatorFloorConfig(
                        elevator_id=elevator.elevator_id,
                        floor_index=i,
                        label=label,
                        openings_front=True,
                        openings_rear=True,
                    ))

                session.add(ElevatorData(
                    elevator_id=elevator.elevator_id,
                    group_id=group.group_id,
                    current_landing=0,
                    door_front=False,
                    door_rear=False,
                    online=False,
                ))

        await session.commit()
        logger.info("Database seeded with default users and building data")

from sqlalchemy import delete, select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import Elevator, ElevatorData, ElevatorFloorConfig, Group, group_elevators
from app.schemas.schemas import DadConfigPayload


async def apply_dad_config(session: AsyncSession, payload: DadConfigPayload) -> Group:
    g = payload.group

    result = await session.execute(select(Group).where(Group.device_id == g.device_id))
    group = result.scalar_one_or_none()

    if group:
        group.group_name = g.name
        group.description = g.description
        group.num_floors = g.number_of_floors
        group.number_of_cars = g.number_of_cars
        group.is_smartrise = g.is_smartrise
        group.ip_address = g.ip_address
    else:
        res = await session.execute(select(func.max(Group.dad_group_id)))
        max_id = res.scalar()
        dad_group_id = (max_id or 0) + 1

        group = Group(
            dad_group_id=dad_group_id,
            device_id=g.device_id,
            group_name=g.name,
            description=g.description,
            num_floors=g.number_of_floors,
            number_of_cars=g.number_of_cars,
            is_smartrise=g.is_smartrise,
            ip_address=g.ip_address,
        )
        session.add(group)
        await session.flush()

    existing_cars = await session.execute(
        select(Elevator).where(Elevator.primary_group_id == group.group_id)
    )
    cars_by_id = {e.dad_car_id: e for e in existing_cars.scalars().all()}
    seen_car_ids: set[int] = set()

    for car in payload.cars:
        seen_car_ids.add(car.id)
        elevator = cars_by_id.get(car.id)

        if elevator:
            elevator.label = car.name
            elevator.landing_offset = car.group_landing_offset
            elevator.bottom_position = car.bottom_position
            elevator.num_floors = car.floor_count
            elevator.floor_height = car.floor_height
            elevator.speed = car.speed
            elevator.has_rear = car.has_rear
        else:
            elevator = Elevator(
                dad_car_id=car.id,
                primary_group_id=group.group_id,
                label=car.name,
                landing_offset=car.group_landing_offset,
                bottom_position=car.bottom_position,
                floor_height=car.floor_height,
                num_floors=car.floor_count,
                speed=car.speed,
                has_rear=car.has_rear,
            )
            session.add(elevator)
            await session.flush()
            await session.execute(
                group_elevators.insert().values(group_id=group.group_id, elevator_id=elevator.elevator_id)
            )

            data = ElevatorData(elevator_id=elevator.elevator_id, group_id=group.group_id, online=False)
            session.add(data)

        await session.execute(delete(ElevatorFloorConfig).where(ElevatorFloorConfig.elevator_id == elevator.elevator_id))

        for floor in car.floors:

            session.add(
                ElevatorFloorConfig(
                    elevator_id=elevator.elevator_id,
                    floor_index=floor.index,
                    label=floor.label,
                    openings_front=floor.openings_front,
                    openings_rear=floor.openings_rear,
                )
            )

    for car_id, elevator in cars_by_id.items():
        if car_id not in seen_car_ids:
            await session.delete(elevator)

    await session.flush()
    return group

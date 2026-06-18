import { Link } from 'react-router-dom';
import { StatusBadge, DoorIndicator } from './StatusBadge';
import type { Elevator } from '../types';
import { getElevatorStatus } from '../types';

interface ElevatorCardProps {
  elevator: Elevator;
  groupName?: string;
  compact?: boolean;
}

export default function ElevatorCard({ elevator, groupName, compact }: ElevatorCardProps) {
  const status = getElevatorStatus(elevator);
  const data = elevator.data;

  return (
    <Link
      to={`/elevator/${elevator.elevator_id}`}
      className="glass-panel-hover p-4 block animate-slide-up"
    >
      <div className="flex items-start justify-between mb-2">
        <div>
          <h3 className="font-semibold text-white text-sm">{elevator.label}</h3>
          <p className="text-[10px] text-gray-500">
            {groupName && `${groupName} · `}Car {elevator.dad_car_id}
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {!compact && (
        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
          <div className="bg-black/20 rounded-lg p-2">
            <p className="text-[10px] text-gray-500">Floor</p>
            <p className="text-lg font-bold text-accent-teal mono">
              {data?.current_landing ?? '—'}
            </p>
          </div>
          <div className="bg-black/20 rounded-lg p-2">
            <p className="text-[10px] text-gray-500">Speed</p>
            <p className="text-lg font-bold text-accent-cyan mono">{data?.speed ?? '—'}</p>
          </div>
          <div className="bg-black/20 rounded-lg p-2">
            <p className="text-[10px] text-gray-500">Doors</p>
            <div className="flex flex-col gap-0.5 mt-1 items-center">
              <DoorIndicator label="F" open={data?.door_front ?? false} />
              <DoorIndicator label="R" open={data?.door_rear ?? false} />
            </div>
          </div>
        </div>
      )}
    </Link>
  );
}

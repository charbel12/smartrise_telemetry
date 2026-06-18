import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import { useWebSocket } from '../hooks/useWebSocket';
import Building3D from '../components/Building3D';
import { StatusBadge, DoorIndicator } from '../components/StatusBadge';
import EventLog from '../components/EventLog';
import type { Elevator, Group } from '../types';
import { getElevatorStatus } from '../types';

export default function ElevatorDetail() {
  const { id } = useParams<{ id: string }>();
  const [elevator, setElevator] = useState<Elevator | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [events, setEvents] = useState<import('../types').Event[]>([]);
  const { elevatorUpdates, events: liveEvents } = useWebSocket(`elevator:${id}`);

  useEffect(() => {
    if (!id) return;
    api.getElevator(id).then(async (e) => {
      setElevator(e);
      if (e.group_ids[0]) {
        const g = await api.getGroup(e.group_ids[0]);
        setGroup(g);
      }
    });
    api.getRecentEvents(100, id).then(setEvents);
  }, [id]);

  const live = id ? elevatorUpdates[id] : undefined;
  const merged = elevator
    ? { ...elevator, data: live ? { ...elevator.data!, ...live } as Elevator['data'] : elevator.data }
    : null;

  const allEvents = [...liveEvents.filter((e) => e.elevator_id === id), ...events]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 100);

  if (!merged || !group) {
    return <div className="glass-panel p-8 text-center text-gray-500">Loading car...</div>;
  }

  const status = getElevatorStatus(merged);
  const data = merged.data;

  return (
    <div className="space-y-4">
      <Link to="/monitor" className="btn-ghost inline-flex items-center gap-1 text-sm">
        <ArrowLeft size={14} /> Back to Monitor
      </Link>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">{merged.label}</h1>
          <p className="text-sm text-gray-400">
            {group.group_name} · Car ID {merged.dad_car_id} · {group.device_id}
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <Building3D
            group={{ ...group, num_floors: merged.num_floors }}
            elevators={[merged]}
            liveData={elevatorUpdates}
            className="h-[500px]"
          />
        </div>

        <div className="space-y-3">
          <div className="glass-panel p-4 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] text-gray-500">Current Floor</p>
              <p className="text-2xl font-bold text-accent-teal mono">{data?.current_landing ?? '—'}</p>
            </div>
            <div>
              <p className="text-[10px] text-gray-500">Speed</p>
              <p className="text-2xl font-bold text-accent-cyan mono">{data?.speed ?? 0}</p>
            </div>
            <div>
              <p className="text-[10px] text-gray-500">Front Door</p>
              <DoorIndicator label="Front" open={data?.door_front ?? false} />
            </div>
            <div>
              <p className="text-[10px] text-gray-500">Rear Door</p>
              <DoorIndicator label="Rear" open={data?.door_rear ?? false} />
            </div>
            <div>
              <p className="text-[10px] text-gray-500">Safety</p>
              <p className={`text-sm font-medium ${data?.safety_faulted ? 'text-red-400' : 'text-accent-green'}`}>
                {data?.safety_faulted ? 'FAULT' : 'OK'}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-gray-500">SmartRise</p>
              <p className="text-sm font-medium text-white">{data?.is_smartrise ? 'Yes' : 'No'}</p>
            </div>
          </div>

          {merged.floor_configs.length > 0 && (
            <div className="glass-panel p-4">
              <h3 className="text-sm font-semibold text-gray-300 mb-2">Floor Labels</h3>
              <div className="max-h-40 overflow-y-auto space-y-1 text-xs">
                {merged.floor_configs.map((f) => (
                  <div key={f.floor_index} className="flex justify-between text-gray-400">
                    <span>F{f.floor_index}</span>
                    <span>{f.front_label} / {f.rear_label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <EventLog events={allEvents} elevators={[merged]} groups={[group]} maxHeight="250px" />
        </div>
      </div>
    </div>
  );
}

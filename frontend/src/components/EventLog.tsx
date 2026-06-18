import type { Event, Elevator, Group } from '../types';

const TYPE_COLORS: Record<string, string> = {
  FLOOR_CHANGE: 'text-accent-cyan',
  DOOR_OPEN_F: 'text-accent-green',
  DOOR_CLOSE_F: 'text-gray-400',
  DOOR_OPEN_R: 'text-accent-green',
  DOOR_CLOSE_R: 'text-gray-400',
  FAULT: 'text-red-400',
};

export default function EventLog({
  events,
  elevators = [],
  groups = [],
  maxHeight = '300px',
}: {
  events: Event[];
  elevators?: Elevator[];
  groups?: Group[];
  maxHeight?: string;
}) {
  const elevMap = Object.fromEntries(elevators.map((e) => [e.elevator_id, e]));
  const groupMap = Object.fromEntries(groups.map((g) => [g.group_id, g]));

  const formatEventMessage = (ev: Event) => {
    const elevator = elevMap[ev.elevator_id];
    let group = ev.group_id ? groupMap[ev.group_id] : null;
    if (!group && elevator && elevator.group_ids && elevator.group_ids.length > 0) {
      group = groupMap[elevator.group_ids[0]];
    }

    const groupPrefix = group ? `${group.group_name}: ` : '';
    const carLabel = elevator ? `${elevator.label}: ` : `${ev.elevator_id.slice(0, 8)}: `;

    const getFloorLabel = (floorIndex: number) => {
      const cfg = elevator?.floor_configs?.find((f) => f.floor_index === floorIndex);
      return cfg?.label || `Floor ${floorIndex}`;
    };

    const payload = ev.payload || {};

    switch (ev.event_type) {
      case 'FLOOR_CHANGE': {
        const fromVal = typeof payload.from === 'number' ? payload.from : 0;
        const toVal = typeof payload.to === 'number' ? payload.to : 0;
        return `${groupPrefix}${carLabel}Floor ${getFloorLabel(fromVal)} to Floor ${getFloorLabel(toVal)}`;
      }
      case 'DOOR_OPEN_F':
      case 'DOOR_CLOSE_F':
      case 'DOOR_OPEN_R':
      case 'DOOR_CLOSE_R': {
        const floorVal = typeof payload.floor === 'number' ? payload.floor : 0;
        const doorName = ev.event_type.endsWith('_R') ? 'Rear' : 'Front';
        const action = ev.event_type.includes('OPEN') ? 'opened' : 'closed';
        return `${groupPrefix}${carLabel}${doorName} door ${action} at ${getFloorLabel(floorVal)}`;
      }
      case 'FAULT': {
        const floorVal = typeof payload.floor === 'number' ? payload.floor : 0;
        return `${groupPrefix}${carLabel}Safety Fault at ${getFloorLabel(floorVal)}`;
      }
      default:
        return `${groupPrefix}${carLabel}${ev.event_code || ev.event_type}`;
    }
  };

  return (
    <div className="glass-panel p-4">
      <h3 className="text-sm font-semibold text-gray-300 mb-3">Live Event Log</h3>
      <div className="overflow-y-auto space-y-1 mono text-xs" style={{ maxHeight }}>
        {events.length === 0 && <p className="text-gray-600 py-4 text-center">Waiting for events...</p>}
        {events.map((ev, i) => (
          <div key={`${ev.time}-${i}`} className="flex gap-2 py-1 border-b border-white/5">
            <span className="text-gray-600 shrink-0">
              {new Date(ev.time).toLocaleTimeString()}
            </span>
            <span className={`shrink-0 font-medium ${TYPE_COLORS[ev.event_type] || 'text-gray-400'}`}>
              {ev.event_type}
            </span>
            <span className="text-gray-300 truncate" title={formatEventMessage(ev)}>
              {formatEventMessage(ev)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../lib/api';
import type { Event, Elevator, Group } from '../types';

const EVENT_TYPES = ['FLOOR_CHANGE', 'DOOR_OPEN_F', 'DOOR_CLOSE_F', 'DOOR_OPEN_R', 'DOOR_CLOSE_R', 'FAULT'];

export default function EventsTimeline() {
  const [events, setEvents] = useState<Event[]>([]);
  const [elevators, setElevators] = useState<Elevator[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedElevators, setSelectedElevators] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.getElevators(), api.getGroups()]).then(([e, g]) => {
      setElevators(e);
      setGroups(g);
    });
    loadEvents();
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const result = await api.queryEvents({
        elevator_ids: selectedElevators.length ? selectedElevators : undefined,
        event_types: selectedTypes.length ? selectedTypes : undefined,
        page: 1,
        page_size: 100,
      });
      setEvents(result);
    } finally {
      setLoading(false);
    }
  };

  const toggleElevator = (id: string) => {
    setSelectedElevators((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleType = (t: string) => {
    setSelectedTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  };

  const elevMap = Object.fromEntries(elevators.map((e) => [e.elevator_id, e.label]));
  const groupMap = Object.fromEntries(groups.map((g) => [g.group_id, g.group_name]));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-white">Events Timeline</h1>

      <div className="glass-panel p-4 space-y-3">
        <div>
          <p className="text-xs text-gray-500 mb-2">Event Types</p>
          <div className="flex flex-wrap gap-1.5">
            {EVENT_TYPES.map((t) => (
              <button
                key={t}
                onClick={() => toggleType(t)}
                className={`px-2.5 py-1 rounded text-xs ${
                  selectedTypes.includes(t) ? 'bg-accent-teal/20 text-accent-teal' : 'btn-ghost'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs text-gray-500 mb-2">Elevators</p>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {elevators.map((e) => (
              <button
                key={e.elevator_id}
                onClick={() => toggleElevator(e.elevator_id)}
                className={`px-2.5 py-1 rounded text-xs ${
                  selectedElevators.includes(e.elevator_id) ? 'bg-accent-teal/20 text-accent-teal' : 'btn-ghost'
                }`}
              >
                {e.label}
              </button>
            ))}
          </div>
        </div>
        <button onClick={loadEvents} disabled={loading} className="btn-primary flex items-center gap-1.5">
          <Search size={14} /> {loading ? 'Searching...' : 'Search Events'}
        </button>
      </div>

      <div className="glass-panel overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/5 text-left text-xs text-gray-500">
              <th className="p-3">Time</th>
              <th className="p-3">Elevator</th>
              <th className="p-3">Building</th>
              <th className="p-3">Type</th>
              <th className="p-3">Code</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev, i) => (
              <tr key={`${ev.time}-${i}`} className="border-b border-white/5 hover:bg-white/2">
                <td className="p-3 mono text-xs text-gray-400">
                  {new Date(ev.time).toLocaleString()}
                </td>
                <td className="p-3 text-white">{elevMap[ev.elevator_id] || ev.elevator_id.slice(0, 8)}</td>
                <td className="p-3 text-gray-400">{ev.group_id ? groupMap[ev.group_id] : '—'}</td>
                <td className="p-3">
                  <span className={`text-xs font-medium ${
                    ev.event_type === 'FAULT' ? 'text-red-400' :
                    ev.event_type.includes('DOOR') ? 'text-accent-green' : 'text-accent-cyan'
                  }`}>
                    {ev.event_type}
                  </span>
                </td>
                <td className="p-3 text-gray-500 text-xs">{ev.event_code}</td>
              </tr>
            ))}
            {events.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-gray-600">No events found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

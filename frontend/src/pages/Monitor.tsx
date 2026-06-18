import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Filter } from 'lucide-react';
import { api } from '../lib/api';
import { useWebSocket } from '../hooks/useWebSocket';
import ElevatorCard from '../components/ElevatorCard';
import { StatusBadge } from '../components/StatusBadge';
import type { Elevator, Group } from '../types';
import { getElevatorStatus, type ElevatorStatus } from '../types';

const STATUS_FILTERS: (ElevatorStatus | 'all')[] = ['all', 'active', 'idle', 'fault', 'offline'];

export default function Monitor() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [elevators, setElevators] = useState<Elevator[]>([]);
  const [watchedIds, setWatchedIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('telemetry_watched_elevators');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch { return new Set(); }
  });
  const [statusFilter, setStatusFilter] = useState<ElevatorStatus | 'all'>('all');
  const [groupFilter, setGroupFilter] = useState<number | null>(null);
  const [showWatchedOnly, setShowWatchedOnly] = useState(false);
  const { elevatorUpdates } = useWebSocket();

  useEffect(() => {
    Promise.all([api.getGroups(), api.getElevators(undefined, 1, 500)]).then(([g, e]) => {
      setGroups(g);
      setElevators(e);
      if (watchedIds.size === 0) {
        const all = new Set(e.map((ev) => ev.elevator_id));
        setWatchedIds(all);
        localStorage.setItem('telemetry_watched_elevators', JSON.stringify([...all]));
      }
    });
  }, []);

  const merged = useMemo(
    () =>
      elevators.map((e) => {
        const live = elevatorUpdates[e.elevator_id];
        return live ? { ...e, data: { ...e.data!, ...live } as Elevator['data'] } : e;
      }),
    [elevators, elevatorUpdates],
  );

  const filtered = merged.filter((e) => {
    if (showWatchedOnly && !watchedIds.has(e.elevator_id)) return false;
    if (groupFilter && !e.group_ids.includes(groupFilter)) return false;
    if (statusFilter !== 'all' && getElevatorStatus(e) !== statusFilter) return false;
    return true;
  });

  const toggleWatch = (id: string) => {
    setWatchedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem('telemetry_watched_elevators', JSON.stringify([...next]));
      return next;
    });
  };

  const groupMap = Object.fromEntries(groups.map((g) => [g.group_id, g.group_name]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">Elevator Monitor</h1>
          <p className="text-xs text-gray-500">{filtered.length} of {merged.length} elevators shown</p>
        </div>
        <button
          onClick={() => setShowWatchedOnly(!showWatchedOnly)}
          className={`btn-primary flex items-center gap-1.5 text-xs ${showWatchedOnly ? 'bg-accent-teal/30' : ''}`}
        >
          {showWatchedOnly ? <Eye size={14} /> : <EyeOff size={14} />}
          {showWatchedOnly ? 'Watched Only' : 'Show All'}
        </button>
      </div>

      <div className="glass-panel p-3 flex flex-wrap gap-2 items-center">
        <Filter size={14} className="text-gray-500" />
        <button
          onClick={() => setGroupFilter(null)}
          className={`px-2.5 py-1 rounded text-xs ${!groupFilter ? 'bg-accent-teal/20 text-accent-teal' : 'btn-ghost'}`}
        >
          All Buildings
        </button>
        {groups.map((g) => (
          <button
            key={g.group_id}
            onClick={() => setGroupFilter(g.group_id)}
            className={`px-2.5 py-1 rounded text-xs ${
              groupFilter === g.group_id ? 'bg-accent-teal/20 text-accent-teal' : 'btn-ghost'
            }`}
          >
            {g.group_name}
          </button>
        ))}
        <span className="w-px h-4 bg-white/10 mx-1" />
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-2.5 py-1 rounded text-xs capitalize ${
              statusFilter === s ? 'bg-accent-teal/20 text-accent-teal' : 'btn-ghost'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Grouped by building */}
      {groups
        .filter((g) => !groupFilter || g.group_id === groupFilter)
        .map((g) => {
          const groupElevs = filtered.filter((e) => e.group_ids.includes(g.group_id));
          if (groupElevs.length === 0) return null;
          return (
            <div key={g.group_id}>
              <div className="flex items-center gap-2 mb-2">
                <h2 className="text-sm font-semibold text-gray-300">{g.group_name}</h2>
                <span className="text-[10px] text-gray-600">{groupElevs.length} cars</span>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {groupElevs.map((e) => (
                  <div key={e.elevator_id} className="relative">
                    <button
                      onClick={() => toggleWatch(e.elevator_id)}
                      className="absolute top-2 right-2 z-10 p-1 rounded bg-black/40 hover:bg-black/60"
                      title={watchedIds.has(e.elevator_id) ? 'Remove from watch list' : 'Add to watch list'}
                    >
                      {watchedIds.has(e.elevator_id)
                        ? <Eye size={12} className="text-accent-teal" />
                        : <EyeOff size={12} className="text-gray-600" />}
                    </button>
                    <ElevatorCard elevator={e} groupName={groupMap[g.group_id]} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
    </div>
  );
}

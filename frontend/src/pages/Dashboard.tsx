import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowUpDown, Building2, Wifi } from 'lucide-react';
import { api } from '../lib/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { useAuth } from '../context/auth';
import ElevatorCard from '../components/ElevatorCard';
import EventLog from '../components/EventLog';
import type { DashboardSummary, Elevator, Group } from '../types';
import { getElevatorStatus } from '../types';

export default function Dashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [elevators, setElevators] = useState<Elevator[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<number | null>(null);
  const { elevatorUpdates, events } = useWebSocket();
  const { hasPermission } = useAuth();

  useEffect(() => {
    Promise.all([api.getSummary(), api.getGroups(), api.getElevators()]).then(([s, g, e]) => {
      setSummary(s);
      setGroups(g);
      setElevators(e);
    });

  }, [hasPermission]);

  const mergedElevators = useMemo(
    () =>
      elevators.map((e) => {
        const live = elevatorUpdates[e.elevator_id];
        if (!live) return e;
        return { ...e, data: { ...e.data!, ...live } as Elevator['data'] };
      }),
    [elevators, elevatorUpdates],
  );

  const filtered = useMemo(() => {
    return selectedGroup
      ? mergedElevators.filter((e) => e.group_ids.includes(selectedGroup))
      : mergedElevators;
  }, [mergedElevators, selectedGroup]);

  const displayedGroups = useMemo(() => {
    return selectedGroup
      ? groups.filter((g) => g.group_id === selectedGroup)
      : groups;
  }, [groups, selectedGroup]);

  const stats = [
    { label: 'Total Cars', value: summary?.total_elevators ?? 0, icon: Building2, color: 'text-accent-teal' },
    { label: 'Online', value: summary?.online_elevators ?? 0, icon: Wifi, color: 'text-accent-green' },
    { label: 'Active', value: summary?.active_elevators ?? 0, icon: ArrowUpDown, color: 'text-accent-cyan' },
    { label: 'Faults', value: summary?.fault_elevators ?? 0, icon: AlertTriangle, color: 'text-red-400' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-white">Control Dashboard</h1>
        <Link to="/map" className="btn-primary text-xs">Open Building Map</Link>
      </div>



      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="glass-panel p-4">
            <div className="flex items-center gap-2 mb-2">
              <s.icon size={16} className={s.color} />
              <span className="text-xs text-gray-500">{s.label}</span>
            </div>
            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => setSelectedGroup(null)}
          className={`px-3 py-1.5 rounded-lg text-xs transition-all ${!selectedGroup ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30' : 'btn-ghost'
            }`}
        >
          All Buildings
        </button>
        {groups.map((g) => (
          <button
            key={g.group_id}
            onClick={() => setSelectedGroup(g.group_id)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-all ${selectedGroup === g.group_id
              ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30'
              : 'btn-ghost'
              }`}
          >
            {g.group_name}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-6">
          {displayedGroups.map((group) => {
            const groupElevators = filtered.filter((e) => e.group_ids.includes(group.group_id));
            if (groupElevators.length === 0) return null;
            return (
              <div key={group.group_id} className="space-y-2">
                <div className="flex items-center gap-2 border-b border-gray-800 pb-2">
                  <h2 className="text-sm font-semibold text-accent-teal uppercase tracking-wider">
                    {group.group_name}
                  </h2>
                  <span className="text-xs text-gray-400">
                    ({groupElevators.length} {groupElevators.length === 1 ? 'elevator' : 'elevators'})
                  </span>
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  {groupElevators.map((e) => (
                    <ElevatorCard key={e.elevator_id} elevator={e} groupName={group.group_name} />
                  ))}
                </div>
              </div>
            );
          })}
          
          {selectedGroup === null && filtered.filter((e) => e.group_ids.length === 0).length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 border-b border-gray-800 pb-2">
                <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
                  Unassigned Elevators
                </h2>
                <span className="text-xs text-gray-400">
                  ({filtered.filter((e) => e.group_ids.length === 0).length})
                </span>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                {filtered.filter((e) => e.group_ids.length === 0).map((e) => (
                  <ElevatorCard key={e.elevator_id} elevator={e} />
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="lg:col-span-1">
          <EventLog events={events} elevators={elevators} groups={groups} />
        </div>
      </div>
    </div>
  );
}

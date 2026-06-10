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
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [pendingConfigs, setPendingConfigs] = useState(0);
  const { elevatorUpdates, events } = useWebSocket();
  const { hasPermission } = useAuth();

  useEffect(() => {
    Promise.all([api.getSummary(), api.getGroups(), api.getElevators()]).then(([s, g, e]) => {
      setSummary(s);
      setGroups(g);
      setElevators(e);
    });
    if (hasPermission('manage_elevators')) {
      api.getPendingConfigs().then((c) => setPendingConfigs(c.length));
    }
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

  const filtered = selectedGroup
    ? mergedElevators.filter((e) => e.group_ids.includes(selectedGroup))
    : mergedElevators;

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

      {pendingConfigs > 0 && hasPermission('manage_elevators') && (
        <div className="glass-panel p-4 border-accent-teal/40 flex items-center justify-between animate-slide-up">
          <div className="flex items-center gap-3">
            <Activity className="text-accent-teal" size={20} />
            <div>
              <p className="text-sm font-medium text-white">Pending Configuration Sync</p>
              <p className="text-xs text-gray-400">{pendingConfigs} configuration(s) awaiting review from DAD wizard</p>
            </div>
          </div>
          <Link to="/admin" className="btn-primary">Review & Sync</Link>
        </div>
      )}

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
          className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
            !selectedGroup ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30' : 'btn-ghost'
          }`}
        >
          All Buildings
        </button>
        {groups.map((g) => (
          <button
            key={g.group_id}
            onClick={() => setSelectedGroup(g.group_id)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
              selectedGroup === g.group_id
                ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30'
                : 'btn-ghost'
            }`}
          >
            {g.group_name}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3">
          {filtered.map((e) => {
            const groupName = groups.find((g) => e.group_ids.includes(g.group_id))?.group_name;
            return <ElevatorCard key={e.elevator_id} elevator={e} groupName={groupName} />;
          })}
        </div>
        <EventLog events={events} />
      </div>
    </div>
  );
}

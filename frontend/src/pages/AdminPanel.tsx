import { useEffect, useMemo, useState } from 'react';
import { Check, X, Users, Settings, Play, Server, AlertCircle, Building2, Trash2, Save } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/auth';
import type { Group, PendingConfig, User } from '../types';

export default function AdminPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [tab, setTab] = useState<'users' | 'simulate' | 'groups'>('simulate');
  const { hasPermission } = useAuth();

  const canManageGroups = hasPermission('manage_elevators');
  const canManageUsers = hasPermission('manage_users');

  // Mock Simulator Form State
  const [rpiName, setRpiName] = useState('West Tower');
  const [rpiDeviceId, setRpiDeviceId] = useState('gw-west-tower');
  const [rpiFloors, setRpiFloors] = useState(12);
  const [rpiCars, setRpiCars] = useState(2);
  const [rpiIp, setRpiIp] = useState('192.168.1.50');
  const [rpiSmartrise, setRpiSmartrise] = useState(false);
  const [simMessage, setSimMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [groupsMessage, setGroupsMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [groupEdits, setGroupEdits] = useState<Record<string, { group_name: string }>>({});
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  useEffect(() => {
    if (canManageUsers) api.getUsers().then(setUsers);
  }, [canManageUsers]);

  const refreshGroups = async () => {
    const g = await api.getGroups();
    setGroups(g);
    setGroupEdits((prev) => {
      const next: Record<string, { group_name: string }> = { ...prev };
      for (const item of g) {
        if (!next[item.group_id]) next[item.group_id] = { group_name: item.group_name };
      }
      return next;
    });
  };

  useEffect(() => {
    if (canManageGroups) refreshGroups();
  }, [canManageGroups]);

  const sortedGroups = useMemo(() => {
    return [...groups].sort((a, b) => (a.group_name || '').localeCompare(b.group_name || ''));
  }, [groups]);

  const handleSimulatePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimMessage(null);

    // Auto-generate cars structure based on the number of cars and floors
    const carsList = [];
    for (let i = 0; i < rpiCars; i++) {
      const carName = `Car ${String.fromCharCode(65 + i)}`; // Car A, Car B...
      const floorsList = [];
      for (let f = 0; f < rpiFloors; f++) {
        const floorLabel = f === 0 ? 'G' : String(f);
        floorsList.push({
          index: f,
          label: floorLabel,
          openings_front: true,
          openings_rear: true,
        });
      }
      carsList.push({
        id: i,
        name: carName,
        speed: 0,
        group_landing_offset: 0,
        bottom_position: 0,
        floor_height: 3.2,
        has_rear: true,
        floor_count: rpiFloors,
        floors: floorsList,
      });
    }

    const payload = {
      group: {
        device_id: rpiDeviceId,
        name: rpiName,
        description: `${rpiName} building gateway - dynamic simulation`,
        number_of_cars: rpiCars,
        number_of_floors: rpiFloors,
        is_smartrise: rpiSmartrise,
        ip_address: rpiIp,
      },
      cars: carsList,
    };

    try {
      const res = await api.publishMockConfig(payload);
      setSimMessage({
        type: 'success',
        text: `Successfully published config for "${rpiDeviceId}"! Generated Group ID: ${res.group_id}`,
      });
    } catch (err: any) {
      setSimMessage({
        type: 'error',
        text: err.message || 'Failed to publish mock configuration',
      });
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-white">Administration</h1>

      <div className="flex gap-2 flex-wrap">
        {canManageGroups && (
          <button
            onClick={() => setTab('simulate')}
            className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 transition-all ${
              tab === 'simulate' ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30 font-semibold' : 'btn-ghost'
            }`}
          >
            <Play size={14} /> Simulate Raspberry Pi
          </button>
        )}
        {canManageUsers && (
          <button
            onClick={() => setTab('users')}
            className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 transition-all ${
              tab === 'users' ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30 font-semibold' : 'btn-ghost'
            }`}
          >
            <Users size={14} /> Users
          </button>
        )}
        {canManageGroups && (
          <button
            onClick={() => setTab('groups')}
            className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 transition-all ${
              tab === 'groups' ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30 font-semibold' : 'btn-ghost'
            }`}
          >
            <Building2 size={14} /> Groups
          </button>
        )}
      </div>



      {tab === 'simulate' && (
        <div className="glass-panel p-6 max-w-xl animate-slide-up">
          <div className="flex items-center gap-2 mb-4 border-b border-white/5 pb-3">
            <Play size={18} className="text-accent-teal" />
            <h2 className="text-md font-bold text-white">Deploy Mock Raspberry Pi Gateway</h2>
          </div>
          <p className="text-xs text-gray-400 mb-4">
            Simulate a Raspberry Pi device booting up at a new building site, reading local elevator control registers, and publishing its telemetry configurations over MQTT.
          </p>

          <form onSubmit={handleSimulatePublish} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1">Building Name</label>
                <input
                  type="text"
                  required
                  value={rpiName}
                  onChange={(e) => setRpiName(e.target.value)}
                  className="input-field"
                  placeholder="e.g. West Tower"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1">Device ID (MAC / Config ID)</label>
                <input
                  type="text"
                  required
                  value={rpiDeviceId}
                  onChange={(e) => setRpiDeviceId(e.target.value)}
                  className="input-field"
                  placeholder="e.g. gw-west-tower"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1">No. of Floors</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={127}
                  value={rpiFloors}
                  onChange={(e) => setRpiFloors(Number(e.target.value))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1">No. of Cars (1 - 8)</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={8}
                  value={rpiCars}
                  onChange={(e) => setRpiCars(Number(e.target.value))}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1">Gateway IP Address</label>
                <input
                  type="text"
                  required
                  value={rpiIp}
                  onChange={(e) => setRpiIp(e.target.value)}
                  className="input-field"
                  placeholder="e.g. 192.168.1.50"
                />
              </div>
              <div className="flex items-center h-full pt-5">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rpiSmartrise}
                    onChange={(e) => setRpiSmartrise(e.target.checked)}
                    className="w-4 h-4 rounded border-white/10 bg-black/30 text-accent-teal focus:ring-0"
                  />
                  <span className="text-xs text-gray-400 font-semibold">Is SmartRise System</span>
                </label>
              </div>
            </div>

            {simMessage && (
              <div className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
                simMessage.type === 'success' ? 'bg-accent-green/15 text-accent-green border border-accent-green/30' : 'bg-red-500/15 text-red-400 border border-red-500/30'
              }`}>
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{simMessage.text}</span>
              </div>
            )}

            <button type="submit" className="btn-primary w-full flex items-center justify-center gap-2 mt-2 py-2.5">
              <Play size={14} className="fill-current" />
              Deploy Simulated Gateway Configuration
            </button>
          </form>
        </div>
      )}

      {tab === 'users' && (
        <div className="glass-panel overflow-hidden animate-slide-up">
          {/* Mobile: cards */}
          <div className="p-3 space-y-2 sm:hidden">
            {users.map((u) => (
              <div key={u.id} className="rounded-xl border border-white/5 bg-black/20 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-white font-semibold truncate">{u.username}</div>
                    <div className="text-xs text-gray-400 truncate">{u.full_name || '—'}</div>
                    <div className="text-xs text-gray-500 truncate">{u.email || '—'}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`text-xs font-semibold ${u.is_active ? 'text-accent-green' : 'text-gray-500'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex gap-1 flex-wrap">
                  {u.roles.map((r) => (
                    <span
                      key={r.id}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-accent-teal/10 text-accent-teal font-semibold"
                    >
                      {r.name}
                    </span>
                  ))}
                  {u.roles.length === 0 && <span className="text-[10px] text-gray-500">No roles</span>}
                </div>
              </div>
            ))}
            {users.length === 0 && <div className="text-xs text-gray-500 p-2">No users found.</div>}
          </div>

          {/* >= sm: table (scrollable if needed) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="border-b border-white/5 text-left text-xs text-gray-500">
                  <th className="p-3">Username</th>
                  <th className="p-3">Name</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Roles</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-white/5 hover:bg-white/[0.01]">
                    <td className="p-3 text-white font-medium whitespace-nowrap">{u.username}</td>
                    <td className="p-3 text-gray-400">{u.full_name}</td>
                    <td className="p-3 text-gray-400">{u.email}</td>
                    <td className="p-3">
                      <div className="flex gap-1 flex-wrap">
                        {u.roles.map((r) => (
                          <span key={r.id} className="text-[10px] px-1.5 py-0.5 rounded bg-accent-teal/10 text-accent-teal font-semibold">
                            {r.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span className={`text-xs ${u.is_active ? 'text-accent-green' : 'text-gray-500'}`}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-4 text-xs text-gray-500">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'groups' && (
        <div className="glass-panel p-4 animate-slide-up">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="min-w-0">
              <h2 className="text-md font-bold text-white flex items-center gap-2">
                <Building2 size={18} className="text-accent-teal" /> Manage Groups
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Rename a group (alias) or remove it. Device IDs are normalized server-side.
              </p>
            </div>
            <button
              onClick={async () => {
                setGroupsMessage(null);
                try {
                  await refreshGroups();
                } catch (e: any) {
                  setGroupsMessage({ type: 'error', text: e.message || 'Failed to refresh groups' });
                }
              }}
              className="btn-ghost shrink-0"
            >
              Refresh
            </button>
          </div>

          {groupsMessage && (
            <div
              className={`mb-3 p-3 rounded-lg text-xs flex items-start gap-2 ${
                groupsMessage.type === 'success'
                  ? 'bg-accent-green/15 text-accent-green border border-accent-green/30'
                  : 'bg-red-500/15 text-red-400 border border-red-500/30'
              }`}
            >
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{groupsMessage.text}</span>
            </div>
          )}

          {/* Mobile: cards */}
          <div className="space-y-2 sm:hidden">
            {sortedGroups.map((g) => {
              const edit = groupEdits[g.group_id]?.group_name ?? g.group_name;
              const dirty = edit !== g.group_name;
              const busy = busyGroupId === g.group_id;
              return (
                <div key={g.group_id} className="rounded-xl border border-white/5 bg-black/20 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[10px] text-gray-500">Device ID</div>
                      <div className="text-xs text-accent-teal font-semibold truncate">{g.device_id}</div>
                      <div className="text-[10px] text-gray-500 mt-1">Group ID</div>
                    <div className="text-xs text-white font-semibold truncate">{g.group_id}</div>
                    </div>
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (!confirm(`Remove group "${g.group_name}"? This cannot be undone.`)) return;
                        setGroupsMessage(null);
                        setBusyGroupId(g.group_id);
                        try {
                          await api.deleteGroup(g.group_id);
                          setGroupsMessage({ type: 'success', text: 'Group removed.' });
                          await refreshGroups();
                        } catch (e: any) {
                          setGroupsMessage({ type: 'error', text: e.message || 'Failed to remove group' });
                        } finally {
                          setBusyGroupId(null);
                        }
                      }}
                      className="btn-ghost shrink-0 hover:text-red-400 hover:bg-red-500/5 disabled:opacity-50"
                      title="Remove group"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="mt-2">
                    <label className="block text-[10px] font-semibold text-gray-500 mb-1">Alias</label>
                    <input
                      type="text"
                      value={edit}
                      onChange={(e) =>
                        setGroupEdits((prev) => ({
                          ...prev,
                          [g.group_id]: { group_name: e.target.value },
                        }))
                      }
                      className="input-field"
                    />
                  </div>
                  <div className="mt-2 flex justify-end">
                    <button
                      disabled={!dirty || busy}
                      onClick={async () => {
                        setGroupsMessage(null);
                        setBusyGroupId(g.group_id);
                        try {
                          await api.updateGroup(g.group_id, { group_name: edit });
                          setGroupsMessage({ type: 'success', text: 'Group updated.' });
                          await refreshGroups();
                        } catch (e: any) {
                          setGroupsMessage({ type: 'error', text: e.message || 'Failed to update group' });
                        } finally {
                          setBusyGroupId(null);
                        }
                      }}
                      className="btn-primary flex items-center gap-2 disabled:opacity-50"
                    >
                      <Save size={14} /> Save
                    </button>
                  </div>
                </div>
              );
            })}
            {sortedGroups.length === 0 && <div className="text-xs text-gray-500 p-2">No groups found.</div>}
          </div>

          {/* >= sm: table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm min-w-[860px]">
              <thead>
                <tr className="border-b border-white/5 text-left text-xs text-gray-500">
                  <th className="p-3">Alias</th>
                  <th className="p-3">Device ID</th>
                  <th className="p-3">Group ID</th>
                  <th className="p-3">Floors</th>
                  <th className="p-3">Cars</th>
                  <th className="p-3 w-[160px]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedGroups.map((g) => {
                  const edit = groupEdits[g.group_id]?.group_name ?? g.group_name;
                  const dirty = edit !== g.group_name;
                  const busy = busyGroupId === g.group_id;
                  return (
                    <tr key={g.group_id} className="border-b border-white/5 hover:bg-white/[0.01]">
                      <td className="p-3">
                        <input
                          type="text"
                          value={edit}
                          onChange={(e) =>
                            setGroupEdits((prev) => ({
                              ...prev,
                              [g.group_id]: { group_name: e.target.value },
                            }))
                          }
                          className="input-field"
                        />
                      </td>
                      <td className="p-3 text-accent-teal font-semibold whitespace-nowrap">{g.device_id}</td>
                      <td className="p-3 text-white font-semibold whitespace-nowrap">{g.group_id}</td>
                      <td className="p-3 text-gray-400 whitespace-nowrap">{g.num_floors}</td>
                      <td className="p-3 text-gray-400 whitespace-nowrap">{g.number_of_cars}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <button
                            disabled={!dirty || busy}
                            onClick={async () => {
                              setGroupsMessage(null);
                              setBusyGroupId(g.group_id);
                              try {
                                await api.updateGroup(g.group_id, { group_name: edit });
                                setGroupsMessage({ type: 'success', text: 'Group updated.' });
                                await refreshGroups();
                              } catch (e: any) {
                                setGroupsMessage({ type: 'error', text: e.message || 'Failed to update group' });
                              } finally {
                                setBusyGroupId(null);
                              }
                            }}
                            className="btn-primary flex items-center gap-2 disabled:opacity-50"
                            title="Save alias"
                          >
                            <Save size={14} /> Save
                          </button>
                          <button
                            disabled={busy}
                            onClick={async () => {
                              if (!confirm(`Remove group "${g.group_name}"? This cannot be undone.`)) return;
                              setGroupsMessage(null);
                              setBusyGroupId(g.group_id);
                              try {
                                await api.deleteGroup(g.group_id);
                                setGroupsMessage({ type: 'success', text: 'Group removed.' });
                                await refreshGroups();
                              } catch (e: any) {
                                setGroupsMessage({ type: 'error', text: e.message || 'Failed to remove group' });
                              } finally {
                                setBusyGroupId(null);
                              }
                            }}
                            className="btn-ghost hover:text-red-400 hover:bg-red-500/5 disabled:opacity-50"
                            title="Remove group"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {sortedGroups.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-4 text-xs text-gray-500">
                      No groups found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

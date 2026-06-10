import { useEffect, useState } from 'react';
import { Check, X, Users, Settings } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/auth';
import type { PendingConfig, User } from '../types';

export default function AdminPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [pendingConfigs, setPendingConfigs] = useState<PendingConfig[]>([]);
  const [tab, setTab] = useState<'users' | 'configs'>('configs');
  const { hasPermission } = useAuth();

  useEffect(() => {
    if (hasPermission('manage_users')) api.getUsers().then(setUsers);
    if (hasPermission('manage_elevators')) api.getPendingConfigs().then(setPendingConfigs);
  }, [hasPermission]);

  const handleSync = async (id: string, action: 'apply' | 'reject') => {
    await api.syncConfig(id, action);
    setPendingConfigs((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-white">Administration</h1>

      <div className="flex gap-2">
        {hasPermission('manage_elevators') && (
          <button
            onClick={() => setTab('configs')}
            className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 ${
              tab === 'configs' ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30' : 'btn-ghost'
            }`}
          >
            <Settings size={14} /> Config Sync
            {pendingConfigs.length > 0 && (
              <span className="bg-accent-teal/30 text-accent-teal text-[10px] px-1.5 rounded-full">
                {pendingConfigs.length}
              </span>
            )}
          </button>
        )}
        {hasPermission('manage_users') && (
          <button
            onClick={() => setTab('users')}
            className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 ${
              tab === 'users' ? 'bg-accent-teal/20 text-accent-teal border border-accent-teal/30' : 'btn-ghost'
            }`}
          >
            <Users size={14} /> Users
          </button>
        )}
      </div>

      {tab === 'configs' && (
        <div className="space-y-3">
          {pendingConfigs.length === 0 && (
            <div className="glass-panel p-8 text-center text-gray-500">No pending configurations</div>
          )}
          {pendingConfigs.map((config) => (
            <div key={config.id} className="glass-panel p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-white">Device: {config.device_id}</p>
                  <p className="text-xs text-gray-500">
                    Received {new Date(config.received_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleSync(config.id, 'apply')} className="btn-primary flex items-center gap-1 text-xs">
                    <Check size={12} /> Apply
                  </button>
                  <button onClick={() => handleSync(config.id, 'reject')}
                    className="px-3 py-1.5 rounded-lg text-xs text-red-400 border border-red-400/30 hover:bg-red-400/10 flex items-center gap-1">
                    <X size={12} /> Reject
                  </button>
                </div>
              </div>
              <pre className="mt-3 p-3 bg-black/30 rounded-lg text-xs text-gray-400 overflow-x-auto mono">
                {JSON.stringify(config.config_payload, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="glass-panel overflow-hidden">
          <table className="w-full text-sm">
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
                <tr key={u.id} className="border-b border-white/5">
                  <td className="p-3 text-white">{u.username}</td>
                  <td className="p-3 text-gray-400">{u.full_name}</td>
                  <td className="p-3 text-gray-400">{u.email}</td>
                  <td className="p-3">
                    <div className="flex gap-1 flex-wrap">
                      {u.roles.map((r) => (
                        <span key={r.id} className="text-[10px] px-1.5 py-0.5 rounded bg-accent-teal/10 text-accent-teal">
                          {r.name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="p-3">
                    <span className={`text-xs ${u.is_active ? 'text-accent-green' : 'text-gray-500'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

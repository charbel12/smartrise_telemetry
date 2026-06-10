import { NavLink, Outlet } from 'react-router-dom';
import { Building2, LayoutDashboard, Map, Activity, Settings, LogOut, Radio } from 'lucide-react';
import { useAuth } from '../context/auth';
import { useWebSocket } from '../hooks/useWebSocket';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/map', icon: Map, label: 'Building Map' },
  { to: '/monitor', icon: Building2, label: 'Monitor' },
  { to: '/events', icon: Activity, label: 'Events' },
  { to: '/admin', icon: Settings, label: 'Admin', perm: 'manage_users' },
];

export default function Layout() {
  const { user, logout, hasPermission } = useAuth();
  const { connected } = useWebSocket();

  return (
    <div className="flex min-h-screen">
      <aside className="w-56 glass-panel m-3 mr-0 flex flex-col shrink-0">
        <div className="p-4 border-b border-white/5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent-teal/20 flex items-center justify-center">
              <Radio size={16} className="text-accent-teal" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">Telemetry</h1>
              <p className="text-[10px] text-gray-500">Monitor v1.0</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-2 space-y-0.5">
          {navItems.map((item) => {
            if (item.perm && !hasPermission(item.perm)) return null;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-all ${
                    isActive
                      ? 'bg-accent-teal/15 text-accent-teal border border-accent-teal/20'
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`
                }
              >
                <item.icon size={16} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/5">
          <div className="flex items-center gap-2 mb-2">
            <div className={`w-2 h-2 rounded-full ${connected ? 'bg-accent-green animate-pulse' : 'bg-red-400'}`} />
            <span className="text-[10px] text-gray-500">{connected ? 'Live' : 'Reconnecting'}</span>
          </div>
          <p className="text-xs text-gray-400 truncate">{user?.full_name || user?.username}</p>
          <button onClick={logout} className="btn-ghost mt-1 flex items-center gap-1 w-full">
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-3 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}

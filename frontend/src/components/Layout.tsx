import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Building2, LayoutDashboard, Map, Activity, Settings, LogOut, Radio, Menu, X, Key, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/auth';
import { useWebSocket } from '../hooks/useWebSocket';
import { api } from '../lib/api';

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  const toggleMobileMenu = () => setMobileOpen(!mobileOpen);
  const closeMobileMenu = () => setMobileOpen(false);

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);
    try {
      await api.changePassword(oldPassword, newPassword);
      setPasswordMessage({ type: 'success', text: 'Password updated successfully!' });
      setTimeout(() => {
        setPasswordModalOpen(false);
        setOldPassword('');
        setNewPassword('');
        setPasswordMessage(null);
      }, 2000);
    } catch (err: any) {
      setPasswordMessage({ type: 'error', text: err.message || 'Failed to update password' });
    }
  };

  const renderNavLinks = (isDesktop: boolean = false) => (
    <nav className="flex-1 p-2 space-y-0.5 overflow-hidden">
      {navItems.map((item) => {
        if (item.perm && !hasPermission(item.perm)) return null;
        const showLabel = !isDesktop || !desktopCollapsed;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={closeMobileMenu}
            className={({ isActive }) =>
              `flex items-center ${showLabel ? 'gap-2.5 px-3' : 'justify-center px-2'} py-2 rounded-lg text-sm transition-all ${isActive
                ? 'bg-accent-teal/15 text-accent-teal border border-accent-teal/20 font-semibold'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`
            }
            title={!showLabel ? item.label : undefined}
          >
            <item.icon size={16} className="shrink-0" />
            {showLabel && <span className="whitespace-nowrap">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex flex-col lg:flex-row min-h-screen lg:h-screen">
      {/* Mobile Header Bar */}
      <header className="flex lg:hidden items-center justify-between p-3 border-b border-white/5 bg-[#0a0f14]/80 backdrop-blur-md sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-accent-teal/20 flex items-center justify-center">
            <Radio size={16} className="text-accent-teal" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white">Smartrise Telemetry</h1>
            <p className="text-[9px] text-gray-500">Monitor v1.0</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${connected ? 'bg-accent-green animate-pulse' : 'bg-red-400'}`} />
            <span className="text-[10px] text-gray-500">{connected ? 'Live' : 'Offline'}</span>
          </div>
          <button onClick={toggleMobileMenu} className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/5">
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer (Slide out overlay) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          {/* Overlay background */}
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={closeMobileMenu} />

          {/* Drawer Content */}
          <aside className="relative w-64 bg-[#0a0f14] border-r border-white/5 flex flex-col h-full z-50 shadow-2xl animate-slide-in">
            <div className="p-4 border-b border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-accent-teal/20 flex items-center justify-center">
                  <Radio size={16} className="text-accent-teal" />
                </div>
                <div>
                  <h1 className="text-sm font-bold text-white">Smartrise Telemetry</h1>
                  <p className="text-[10px] text-gray-500">Monitor v1.0</p>
                </div>
              </div>
              <button onClick={closeMobileMenu} className="p-1 rounded-lg text-gray-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            {renderNavLinks(false)}

            <div className="p-4 border-t border-white/5 space-y-3">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${connected ? 'bg-accent-green animate-pulse' : 'bg-red-400'}`} />
                <span className="text-[10px] text-gray-500">{connected ? 'Live Telemetry' : 'Reconnecting...'}</span>
              </div>
              <p className="text-xs text-gray-300 truncate font-medium">{user?.full_name || user?.username}</p>
              <button onClick={() => setPasswordModalOpen(true)} className="btn-ghost flex items-center gap-1.5 w-full py-2 hover:bg-white/10">
                <Key size={14} /> Change Password
              </button>
              <button onClick={logout} className="btn-ghost flex items-center gap-1.5 w-full py-2 hover:bg-red-500/10 hover:text-red-400">
                <LogOut size={14} /> Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Sidebar (hidden on mobile) */}
      <aside className={`hidden lg:flex ${desktopCollapsed ? 'w-20' : 'w-60'} transition-all duration-300 ease-in-out glass-panel lg:rounded-none lg:rounded-r-xl lg:m-0 flex-col shrink-0 lg:sticky lg:top-0 lg:h-screen relative z-30`}>
        {/* Collapse Button */}
        <button
          onClick={() => setDesktopCollapsed(!desktopCollapsed)}
          className="absolute -right-3 top-6 bg-[#0a0f14] border border-white/10 rounded-full p-1 text-gray-400 hover:text-white z-50 shadow-lg hidden lg:block"
        >
          {desktopCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>

        <div className="p-4 border-b border-white/5 flex items-center justify-center">
          <div className={`flex items-center ${desktopCollapsed ? 'justify-center' : 'gap-2'} overflow-hidden`}>
            <div className="w-8 h-8 rounded-lg bg-accent-teal/20 flex items-center justify-center shrink-0">
              <Radio size={16} className="text-accent-teal" />
            </div>
            {!desktopCollapsed && (
              <div className="whitespace-nowrap animate-in fade-in duration-300">
                <h1 className="text-sm font-bold text-white">Smartrise Telemetry</h1>
                <p className="text-[10px] text-gray-500">Monitor v1.0</p>
              </div>
            )}
          </div>
        </div>

        {renderNavLinks(true)}

        <div className={`p-3 border-t border-white/5 flex flex-col ${desktopCollapsed ? 'items-center' : ''}`}>
          <div className="flex items-center gap-2 mb-2">
            <div className={`w-2 h-2 rounded-full shrink-0 ${connected ? 'bg-accent-green animate-pulse' : 'bg-red-400'}`} title={connected ? 'Live' : 'Reconnecting'} />
            {!desktopCollapsed && <span className="text-[10px] text-gray-500 whitespace-nowrap">{connected ? 'Live' : 'Reconnecting'}</span>}
          </div>
          {!desktopCollapsed && <p className="text-xs text-gray-400 truncate w-full">{user?.full_name || user?.username}</p>}
          <button onClick={() => setPasswordModalOpen(true)} className={`btn-ghost mt-1 flex items-center ${desktopCollapsed ? 'justify-center p-2' : 'gap-1 w-full'} hover:text-white hover:bg-white/5`} title="Change Password">
            <Key size={desktopCollapsed ? 16 : 12} className="shrink-0" />
            {!desktopCollapsed && <span>Change Password</span>}
          </button>
          <button onClick={logout} className={`btn-ghost mt-1 flex items-center ${desktopCollapsed ? 'justify-center p-2' : 'gap-1 w-full'} hover:text-red-400 hover:bg-red-500/5`} title="Sign out">
            <LogOut size={desktopCollapsed ? 16 : 12} className="shrink-0" />
            {!desktopCollapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="flex-1 p-3 overflow-auto w-full lg:w-auto lg:h-screen">
        <Outlet />
      </main>

      {/* Password Modal */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setPasswordModalOpen(false)} />
          <div className="glass-panel p-6 w-full max-w-sm relative z-10 animate-slide-up">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Key size={18} className="text-accent-teal" /> Change Password
              </h2>
              <button onClick={() => setPasswordModalOpen(false)} className="text-gray-400 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input-field"
                />
              </div>
              {passwordMessage && (
                <div className={`p-3 rounded-lg text-xs flex items-start gap-2 ${passwordMessage.type === 'success' ? 'bg-accent-green/15 text-accent-green border border-accent-green/30' : 'bg-red-500/15 text-red-400 border border-red-500/30'
                  }`}>
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span>{passwordMessage.text}</span>
                </div>
              )}
              <button type="submit" className="btn-primary w-full py-2 flex justify-center">
                Update Password
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

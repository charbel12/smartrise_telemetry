import { Circle, Minus, AlertTriangle, WifiOff, Gauge } from 'lucide-react';
import type { ElevatorStatus } from '../types';

const config: Record<ElevatorStatus, { label: string; className: string; icon: typeof Circle }> = {
  active: { label: 'Active', className: 'bg-accent-teal/15 text-accent-teal border-accent-teal/30', icon: Gauge },
  idle: { label: 'Idle', className: 'bg-accent-green/15 text-accent-green border-accent-green/30', icon: Minus },
  fault: { label: 'Fault', className: 'bg-red-500/15 text-red-400 border-red-500/30', icon: AlertTriangle },
  offline: { label: 'Offline', className: 'bg-gray-500/15 text-gray-400 border-gray-500/30', icon: WifiOff },
};

export function StatusBadge({ status }: { status: ElevatorStatus }) {
  const c = config[status];
  const Icon = c.icon;
  return (
    <span className={`status-badge border ${c.className}`}>
      <Icon size={10} className={status === 'active' ? 'animate-pulse' : ''} />
      {c.label}
    </span>
  );
}

export function DoorIndicator({ label, open }: { label: string; open: boolean }) {
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded ${open ? 'bg-accent-green/15 text-accent-green' : 'bg-gray-500/15 text-gray-400'}`}>
      {label}: {open ? 'OPEN' : 'CLOSED'}
    </span>
  );
}

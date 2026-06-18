export interface User {
  id: string;
  username: string;
  email: string;
  full_name: string | null;
  is_active: boolean;
  roles: { id: string; name: string }[];
  permissions: string[];
}

export interface Group {
  group_id: number;
  device_id: string;
  group_name: string;
  is_smartrise: boolean;
  description: string | null;
  ip_address: string | null;
  num_floors: number;
  number_of_cars: number;
  elevator_count: number;
  online_count: number;
  fault_count: number;
}

export interface ElevatorData {
  current_landing: number;
  speed: number;
  door_front: boolean;
  door_rear: boolean;
  safety_faulted: boolean;
  is_smartrise: boolean;
  last_update: string;
  online: boolean;
}

export interface Elevator {
  elevator_id: string;
  dad_car_id: number;
  label: string;
  num_floors: number;
  landing_offset: number;
  bottom_position: number;
  floor_height: number;
  group_ids: number[];
  floor_configs: { floor_index: number; front_label: string; rear_label: string }[];
  data: ElevatorData | null;
}

export interface Event {
  time: string;
  elevator_id: string;
  group_id: number | null;
  event_type: string;
  event_code: string | null;
  payload: Record<string, unknown>;
}

export interface DashboardSummary {
  total_elevators: number;
  online_elevators: number;
  fault_elevators: number;
  idle_elevators: number;
  active_elevators: number;
  pending_configs: number;
}

export interface PendingConfig {
  id: string;
  device_id: string;
  config_payload: Record<string, unknown>;
  received_at: string;
  status: string;
}

export interface BuildingPosition {
  groupId: string;
  x: number;
  y: number;
  order: number;
}

export type ElevatorStatus = 'active' | 'idle' | 'fault' | 'offline';

export function getElevatorStatus(e: Elevator): ElevatorStatus {
  if (!e.data?.online) return 'offline';
  if (e.data.safety_faulted) return 'fault';
  if (e.data.speed > 0) return 'active';
  return 'idle';
}

export function doorLabel(open: boolean): string {
  return open ? 'OPEN' : 'CLOSED';
}

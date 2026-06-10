const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function getToken(): string | null {
  return localStorage.getItem('token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (res.status === 401) {
    localStorage.removeItem('token');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Request failed');
  }
  return res.json();
}

export const api = {
  login: (username: string, password: string) =>
    request<{ access_token: string }>('/api/auth/login/json', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  me: () => request<import('../types').User>('/api/auth/me'),

  getGroups: () => request<import('../types').Group[]>('/api/groups'),

  getGroup: (id: string) => request<import('../types').Group>(`/api/groups/${id}`),

  getElevators: (groupId?: string, page = 1, pageSize = 500) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (groupId) params.set('group_id', groupId);
    return request<import('../types').Elevator[]>(`/api/elevators?${params}`);
  },

  getElevator: (id: string) => request<import('../types').Elevator>(`/api/elevators/${id}`),

  getSummary: () => request<import('../types').DashboardSummary>('/api/elevators/summary'),

  getRecentEvents: (limit = 50, elevatorId?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (elevatorId) params.set('elevator_id', elevatorId);
    return request<import('../types').Event[]>(`/api/events/recent?${params}`);
  },

  queryEvents: (body: Record<string, unknown>) =>
    request<import('../types').Event[]>('/api/events/query', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getPendingConfigs: () =>
    request<import('../types').PendingConfig[]>('/api/elevators/pending-configs/list'),

  syncConfig: (pendingConfigId: string, action: 'apply' | 'reject') =>
    request('/api/elevators/sync', {
      method: 'POST',
      body: JSON.stringify({ pending_config_id: pendingConfigId, action }),
    }),

  getUsers: () => request<import('../types').User[]>('/api/users'),
};

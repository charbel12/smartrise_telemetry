const getApiUrl = () => {
  const host = window.location.hostname;
  const protocol = window.location.protocol;
  if (host === 'localhost' || host === '127.0.0.1') {
    return import.meta.env.VITE_API_URL || `${protocol}//${host}:8000`;
  }
  return `${protocol}//${host}:8000`;
};
const API_URL = getApiUrl();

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

  getGroup: (id: number) => request<import('../types').Group>(`/api/groups/${id}`),

  updateGroup: (id: number, patch: Partial<import('../types').Group> & { device_id?: string }) =>
    request<import('../types').Group>(`/api/groups/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteGroup: (id: number) =>
    request<{ ok: boolean }>(`/api/groups/${id}`, {
      method: 'DELETE',
    }),

  getElevators: (groupId?: number, page = 1, pageSize = 500) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
    if (groupId !== undefined) params.set('group_id', String(groupId));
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

  changePassword: (oldPassword: string, newPassword: string) =>
    request('/api/users/me/password', {
      method: 'PUT',
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    }),

  getUsers: () => request<import('../types').User[]>('/api/users'),

  publishMockConfig: (payload: Record<string, unknown>) =>
    request<{ group_id: number; device_id: string }>('/api/elevators/device-config', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

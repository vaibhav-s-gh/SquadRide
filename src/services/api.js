const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem('squadride_token');
  const { headers = {}, ...restOptions } = options;

  const res = await fetch(`${API_BASE}${path}`, {
    ...restOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const authAPI = {
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) =>
    apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
};

export const squadAPI = {
  listOpen: () => apiRequest('/squads'),
  match: (payload) => apiRequest('/squads/match', { method: 'POST', body: JSON.stringify(payload) }),
  getDetails: (squadId) => apiRequest(`/squads/${squadId}`),
  sendMessage: (squadId, payload) =>
    apiRequest(`/squads/${squadId}/messages`, { method: 'POST', body: JSON.stringify(payload) }),
  confirmArrival: (squadId, user_id) =>
    apiRequest(`/squads/${squadId}/arrive`, { method: 'PATCH', body: JSON.stringify({ user_id }) }),
};

export const safetyAPI = {
  start: (payload) => apiRequest('/safety/start', { method: 'POST', body: JSON.stringify(payload) }),
  markSafe: (checkinId) => apiRequest(`/safety/${checkinId}/safe`, { method: 'PATCH' }),
  getStatus: (userId) => apiRequest(`/safety/status/${userId}`),
  addContact: (payload) =>
    apiRequest('/safety/contacts', { method: 'POST', body: JSON.stringify(payload) }),
  deleteContact: (contactId) =>
    apiRequest(`/safety/contacts/${contactId}`, { method: 'DELETE' }),
};
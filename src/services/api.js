const API_BASE = 'http://localhost:5000/api';

export async function apiRequest(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export const authAPI = {
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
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
};
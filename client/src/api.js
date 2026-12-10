// Single place for talking to the API. Every function returns parsed JSON
// or throws an ApiError with the server's message.
const BASE_URL = import.meta.env.VITE_API_URL || '';

export class ApiError extends Error {
  constructor(message, status, details = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Is it running?', 0);
  }
  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error;
    const detail = err?.details?.[0]?.message;
    throw new ApiError(detail || err?.message || `Request failed (${res.status})`, res.status, err?.details);
  }
  return data;
}

export const api = {
  listGroups: () => request('/groups'),
  getGroup: (id) => request(`/groups/${id}`),
  createGroup: (name, members) => request('/groups', { method: 'POST', body: { name, members } }),
  deleteGroup: (id) => request(`/groups/${id}`, { method: 'DELETE' }),

  listExpenses: (groupId) => request(`/groups/${groupId}/expenses`),
  addExpense: (groupId, expense) => request(`/groups/${groupId}/expenses`, { method: 'POST', body: expense }),
  deleteExpense: (groupId, expenseId) => request(`/groups/${groupId}/expenses/${expenseId}`, { method: 'DELETE' }),

  getBalances: (groupId) => request(`/groups/${groupId}/balances`),
  getSettleUp: (groupId) => request(`/groups/${groupId}/settle-up`),
  listSettlements: (groupId) => request(`/groups/${groupId}/settlements`),
  addSettlement: (groupId, settlement) => request(`/groups/${groupId}/settlements`, { method: 'POST', body: settlement }),
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:3000";

export type Role = "ADMIN" | "STAFF" | "TENANT";

export type Session = {
  token: string;
  user: { id: string; email: string; name: string; role: Role };
};

async function request<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ? JSON.stringify(body.error) : `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<Session>("/auth/login", null, { method: "POST", body: JSON.stringify({ email, password }) }),
  signup: (email: string, password: string, name: string, role: Role) =>
    request<Session>("/auth/signup", null, {
      method: "POST",
      body: JSON.stringify({ email, password, name, role }),
    }),
  me: (token: string) => request<Session["user"]>("/users/me", token),

  buildings: (token: string) => request<any[]>("/buildings", token),

  myTickets: (token: string) => request<any[]>("/maintenance-tickets", token),
  allTickets: (token: string) => request<any[]>("/maintenance-tickets", token),
  createTicket: (token: string, data: { buildingId: string; title: string; description: string }) =>
    request<any>("/maintenance-tickets", token, { method: "POST", body: JSON.stringify(data) }),
  updateTicket: (token: string, id: string, data: Record<string, unknown>) =>
    request<any>(`/maintenance-tickets/${id}`, token, { method: "PATCH", body: JSON.stringify(data) }),

  myInvoices: (token: string) => request<any[]>("/billing/invoices", token),

  myAccessHistory: (token: string) => request<any[]>("/access/events/me", token),

  incidents: (token: string) => request<any[]>("/security/incidents", token),

  hvacZones: (token: string, buildingId: string) =>
    request<any[]>(`/hvac/zones?buildingId=${buildingId}`, token),
  updateHvacZone: (token: string, id: string, data: Record<string, unknown>) =>
    request<any>(`/hvac/zones/${id}`, token, { method: "PATCH", body: JSON.stringify(data) }),

  floors: (token: string, buildingId: string) => request<any[]>(`/bms/floors?buildingId=${buildingId}`, token),
  devices: (token: string, buildingId: string, floorId?: string, tenantId?: string) => {
    const params = new URLSearchParams({ buildingId });
    if (floorId) params.set("floorId", floorId);
    if (tenantId) params.set("tenantId", tenantId);
    return request<any[]>(`/bms/devices?${params}`, token);
  },
  alarms: (token: string, buildingId: string) =>
    request<any[]>(`/bms/alarms?buildingId=${buildingId}`, token),
  acknowledgeAlarm: (token: string, alarmId: string) =>
    request<any>(`/bms/alarms/${alarmId}/acknowledge`, token, { method: "POST" }),
  sendPointCommand: (token: string, pointId: string, value: number) =>
    request<{ status: string; reason?: string }>(`/bms/points/${pointId}/command`, token, {
      method: "POST",
      body: JSON.stringify({ value }),
    }),
  pointHistory: (token: string, pointId: string, take = 300) =>
    request<{ value: number; recordedAt: string }[]>(`/bms/points/${pointId}/history?take=${take}`, token),
  pointHistoryBulk: (token: string, pointIds: string[], take = 60) =>
    request<Record<string, { value: number; recordedAt: string }[]>>(
      `/bms/points/history/bulk?ids=${pointIds.join(",")}&take=${take}`,
      token,
    ),
};

export { API_BASE };

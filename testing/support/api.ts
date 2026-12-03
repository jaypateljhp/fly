import { API_URL } from '../playwright.config';
import type {
  CreateIncidentResponse,
  FaultKind,
  Incident,
  IncidentHistory,
  JoinIncidentResponse,
  Message,
  MarkerKind,
  MarkerPoint,
  MarkerStyle,
  MarkerVersion,
} from '@cockpit/protocol';

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  const body = (await res.json().catch(() => undefined)) as T & { error?: string };
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${body?.error ?? 'unknown error'}`);
  return body as T;
}

export const health = () => req<{ status: string; simulator: string; video: string; uptime: number }>('/api/health');
export const devices = () => req<{ devices: Array<{ id: string; type: string; name: string }> }>('/api/devices');

export const createIncident = (name: string, title = 'Test incident', role = '') =>
  req<CreateIncidentResponse>('/api/incidents', { method: 'POST', body: JSON.stringify({ title, name, role }) });

export const joinIncident = (incidentId: string, name: string, role = '') =>
  req<JoinIncidentResponse>(`/api/incidents/${incidentId}/join`, { method: 'POST', body: JSON.stringify({ name, role }) });

export const leaveIncident = (incidentId: string, participantId: string) =>
  req<{ ok: true }>(`/api/incidents/${incidentId}/leave`, { method: 'POST', body: JSON.stringify({ participantId }) });

export const endIncident = (incidentId: string, participantId: string) =>
  req<{ incident: Incident }>(`/api/incidents/${incidentId}/end`, { method: 'POST', body: JSON.stringify({ participantId }) });

export const getHistory = (incidentId: string) => req<IncidentHistory>(`/api/incidents/${incidentId}/history`);

export const placeMarker = (incidentId: string, participantId: string, kind: MarkerKind, points: MarkerPoint[], label = '', style: MarkerStyle = 'info') =>
  req<MarkerVersion>(`/api/incidents/${incidentId}/markers`, { method: 'POST', body: JSON.stringify({ participantId, kind, points, label, style }) });

export const sendMessage = (incidentId: string, participantId: string, text: string, urgent = false) =>
  req<Message>(`/api/incidents/${incidentId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ participantId, to: { kind: 'all' }, text, urgent, isDroneRequest: false }),
  });

export const updatePosition = (incidentId: string, participantId: string, latitude: number, longitude: number) =>
  req<{ ok: true }>(`/api/incidents/${incidentId}/participants/${participantId}/position`, {
    method: 'POST',
    body: JSON.stringify({ latitude, longitude }),
  });

export const applyFault = (kind: FaultKind, opts: { deviceId?: string; seconds?: number; value?: number } = {}) =>
  req<unknown>('/api/control/fault', { method: 'POST', body: JSON.stringify({ kind, ...opts }) });

export const clearFaults = () => fetch(`${API_URL}/api/control/fault`, { method: 'DELETE' });

export const controlCommand = (deviceId: string, type: 'takeoff' | 'land') =>
  req<unknown>('/api/control/command', { method: 'POST', body: JSON.stringify({ deviceId, type }) });

/** Creates a fresh incident and guarantees faults are cleared before/after — the baseline every test starts from. */
export async function freshIncident(ownerName = 'Owner', title = 'Test incident') {
  await clearFaults();
  const { incident, participant, sessionToken } = await createIncident(ownerName, title);
  return { incident, owner: participant, ownerSessionToken: sessionToken, url: `/i/${incident.id}` };
}

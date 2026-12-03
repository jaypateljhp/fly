import type {
  CreateIncidentResponse,
  Incident,
  IncidentHistory,
  JoinIncidentResponse,
} from '@cockpit/protocol';
import { apiFetch } from './client';

export function createIncident(title: string, name: string, role: string): Promise<CreateIncidentResponse> {
  return apiFetch<CreateIncidentResponse>('/api/incidents', { method: 'POST', body: { title, name, role } });
}

export function getIncident(id: string): Promise<{ incident: Incident }> {
  return apiFetch<{ incident: Incident }>(`/api/incidents/${id}`);
}

export function joinIncident(id: string, name: string, role: string, sessionToken?: string): Promise<JoinIncidentResponse> {
  return apiFetch<JoinIncidentResponse>(`/api/incidents/${id}/join`, { method: 'POST', body: { name, role, sessionToken } });
}

export function leaveIncident(id: string, participantId: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/api/incidents/${id}/leave`, { method: 'POST', body: { participantId } });
}

export function endIncident(id: string, participantId: string): Promise<{ incident: Incident }> {
  return apiFetch<{ incident: Incident }>(`/api/incidents/${id}/end`, { method: 'POST', body: { participantId } });
}

export function incidentHistory(id: string): Promise<IncidentHistory> {
  return apiFetch<IncidentHistory>(`/api/incidents/${id}/history`);
}

export function updateMyPosition(id: string, participantId: string, latitude: number, longitude: number): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/api/incidents/${id}/participants/${participantId}/position`, {
    method: 'POST',
    body: { latitude, longitude },
  });
}

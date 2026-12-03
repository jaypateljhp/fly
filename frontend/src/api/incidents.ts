import type {
  CreateIncidentResponse,
  Incident,
  IncidentHistory,
  JoinIncidentResponse,
  MarkerKind,
  MarkerPoint,
  MarkerStyle,
  MarkerVersion,
  Message,
  MessageRef,
  MessageTarget,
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

export function placeMarker(
  id: string,
  participantId: string,
  kind: MarkerKind,
  points: MarkerPoint[],
  label: string,
  style: MarkerStyle,
): Promise<MarkerVersion> {
  return apiFetch<MarkerVersion>(`/api/incidents/${id}/markers`, { method: 'POST', body: { participantId, kind, points, label, style } });
}

export function updateMarker(
  id: string,
  participantId: string,
  markerId: string,
  points: MarkerPoint[],
  label: string,
  style: MarkerStyle,
): Promise<MarkerVersion> {
  return apiFetch<MarkerVersion>(`/api/incidents/${id}/markers/${markerId}`, { method: 'POST', body: { participantId, points, label, style } });
}

export function sendMessage(
  id: string,
  participantId: string,
  to: MessageTarget,
  text: string,
  urgent: boolean,
  isDroneRequest: boolean,
  refersTo?: MessageRef,
): Promise<Message> {
  return apiFetch<Message>(`/api/incidents/${id}/messages`, { method: 'POST', body: { participantId, to, text, urgent, isDroneRequest, refersTo } });
}

export function ackMessage(id: string, participantId: string, messageId: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/api/incidents/${id}/messages/${messageId}/ack`, { method: 'POST', body: { participantId } });
}

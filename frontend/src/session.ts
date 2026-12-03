export interface StoredSession {
  participantId: string;
  sessionToken: string;
}

const KEY_PREFIX = 'incident-session:';

export function saveSession(incidentId: string, session: StoredSession): void {
  sessionStorage.setItem(KEY_PREFIX + incidentId, JSON.stringify(session));
}

export function loadSession(incidentId: string): StoredSession | null {
  const raw = sessionStorage.getItem(KEY_PREFIX + incidentId);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function clearSession(incidentId: string): void {
  sessionStorage.removeItem(KEY_PREFIX + incidentId);
}

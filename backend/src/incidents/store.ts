import { randomBytes } from 'node:crypto';
import type { EventActor, Incident, IncidentEvent, IncidentEventType, IncidentHistory, Participant } from '@cockpit/protocol';
import { incidentTopic } from '@cockpit/protocol';

export interface IncidentStoreDeps {
  publish: (msg: { topic: string; payload: unknown }) => void;
  now?: () => number;
}

interface IncidentRecord {
  incident: Incident;
  participants: Map<string, Participant>;
  events: IncidentEvent[];
}

type JoinResult = { participant: Participant; sessionToken: string } | { error: 'not found' | 'ended' };
type MutationResult = { ok: true } | { error: string };

function randomToken(bytes = 18): string {
  return randomBytes(bytes).toString('base64url');
}

/**
 * All incident state in memory. The event log is the source of truth (every
 * mutation appends one); participants are a denormalized view kept in lockstep
 * with it for fast reads, not re-derived from the log on every request. See
 * docs/design/product.md §1.
 */
export class IncidentStore {
  private incidents = new Map<string, IncidentRecord>();
  /** sessionToken -> who it belongs to, flat across all incidents for O(1) identify. */
  private sessionIndex = new Map<string, { incidentId: string; participantId: string }>();
  /** socket.id -> who that connection belongs to, for disconnect handling. */
  private socketIndex = new Map<string, { incidentId: string; participantId: string }>();
  private readonly now: () => number;

  constructor(private deps: IncidentStoreDeps) {
    this.now = deps.now ?? (() => Date.now());
  }

  create(title: string, ownerName: string, ownerRole: string): { incident: Incident; participant: Participant; sessionToken: string } {
    const id = randomToken();
    const incident: Incident = { id, title, status: 'active', createdAt: this.now(), endedAt: null, ownerParticipantId: '' };
    const record: IncidentRecord = { incident, participants: new Map(), events: [] };
    this.incidents.set(id, record);
    const { participant, sessionToken } = this.addParticipant(record, ownerName, ownerRole, true);
    incident.ownerParticipantId = participant.id;
    this.appendEvent(record, this.actorFor(participant), 'incident.started', { title });
    return { incident, participant, sessionToken };
  }

  get(incidentId: string): Incident | undefined {
    return this.incidents.get(incidentId)?.incident;
  }

  join(incidentId: string, name: string, role: string, existingSessionToken?: string): JoinResult {
    const record = this.incidents.get(incidentId);
    if (!record) return { error: 'not found' };

    if (existingSessionToken) {
      const found = this.sessionIndex.get(existingSessionToken);
      if (found && found.incidentId === incidentId) {
        const existing = record.participants.get(found.participantId);
        if (existing) return { participant: existing, sessionToken: existingSessionToken };
      }
    }

    if (record.incident.status === 'ended') return { error: 'ended' };

    const { participant, sessionToken } = this.addParticipant(record, name, role, false);
    this.appendEvent(record, this.actorFor(participant), 'participant.joined', {});
    this.publishParticipants(record);
    return { participant, sessionToken };
  }

  leave(incidentId: string, participantId: string): MutationResult {
    const record = this.incidents.get(incidentId);
    if (!record) return { error: 'not found' };
    const p = record.participants.get(participantId);
    if (!p) return { error: 'no such participant' };
    if (p.status === 'left') return { ok: true };
    p.status = 'left';
    p.leftAt = this.now();
    this.appendEvent(record, this.actorFor(p), 'participant.left', {});
    this.publishParticipants(record);
    return { ok: true };
  }

  end(incidentId: string, participantId: string): { incident: Incident } | { error: string } {
    const record = this.incidents.get(incidentId);
    if (!record) return { error: 'not found' };
    if (record.incident.status === 'ended') return { incident: record.incident };
    if (participantId !== record.incident.ownerParticipantId) return { error: 'only the owner can end the incident' };
    record.incident.status = 'ended';
    record.incident.endedAt = this.now();
    const owner = record.participants.get(participantId);
    this.appendEvent(record, owner ? this.actorFor(owner) : { kind: 'system' }, 'incident.ended', {});
    this.publishStatus(record);
    // Live access stops immediately: drop every socket associated with this incident.
    for (const [socketId, entry] of [...this.socketIndex]) {
      if (entry.incidentId === incidentId) this.socketIndex.delete(socketId);
    }
    return { incident: record.incident };
  }

  updatePosition(incidentId: string, participantId: string, latitude: number, longitude: number): boolean {
    const record = this.incidents.get(incidentId);
    if (!record || record.incident.status === 'ended') return false;
    const p = record.participants.get(participantId);
    if (!p) return false;
    p.position = { latitude, longitude, updatedAt: this.now() };
    p.lastSeenAt = this.now();
    this.publishParticipants(record);
    return true;
  }

  history(incidentId: string): IncidentHistory | undefined {
    const record = this.incidents.get(incidentId);
    if (!record) return undefined;
    return {
      incident: record.incident,
      participants: [...record.participants.values()],
      events: record.events,
    };
  }

  /** Called when a socket's handshake carries a session token (main namespace connect). */
  identify(socketId: string, sessionToken: string): void {
    const found = this.sessionIndex.get(sessionToken);
    if (!found) return;
    const record = this.incidents.get(found.incidentId);
    if (!record || record.incident.status === 'ended') return;
    this.socketIndex.set(socketId, found);
    this.setConnection(record, found.participantId, true);
  }

  /** Called on socket disconnect, regardless of whether it ever identified. */
  disconnectSocket(socketId: string): void {
    const entry = this.socketIndex.get(socketId);
    if (!entry) return;
    this.socketIndex.delete(socketId);
    const record = this.incidents.get(entry.incidentId);
    if (record) this.setConnection(record, entry.participantId, false);
  }

  private setConnection(record: IncidentRecord, participantId: string, connected: boolean): void {
    const p = record.participants.get(participantId);
    if (!p) return;
    const next = connected ? 'connected' : 'disconnected';
    p.lastSeenAt = this.now();
    if (p.connection === next) return;
    p.connection = next;
    this.appendEvent(record, this.actorFor(p), connected ? 'participant.connected' : 'participant.disconnected', {});
    this.publishParticipants(record);
  }

  private addParticipant(record: IncidentRecord, name: string, role: string, isOwner: boolean): { participant: Participant; sessionToken: string } {
    const id = randomToken(9);
    const sessionToken = randomToken();
    const participant: Participant = {
      id,
      incidentId: record.incident.id,
      name,
      role,
      isOwner,
      status: 'joined',
      connection: 'disconnected', // flips to connected once the socket identifies
      joinedAt: this.now(),
      leftAt: null,
      lastSeenAt: this.now(),
      position: null,
    };
    record.participants.set(id, participant);
    this.sessionIndex.set(sessionToken, { incidentId: record.incident.id, participantId: id });
    return { participant, sessionToken };
  }

  private actorFor(p: Participant): EventActor {
    return { participantId: p.id, name: p.name };
  }

  private appendEvent(record: IncidentRecord, actor: EventActor, type: IncidentEventType, data: unknown): IncidentEvent {
    const event: IncidentEvent = { seq: record.events.length + 1, incidentId: record.incident.id, at: this.now(), actor, type, data };
    record.events.push(event);
    this.deps.publish({ topic: incidentTopic(record.incident.id, 'events'), payload: event });
    return event;
  }

  private publishParticipants(record: IncidentRecord): void {
    this.deps.publish({ topic: incidentTopic(record.incident.id, 'participants'), payload: [...record.participants.values()] });
  }

  private publishStatus(record: IncidentRecord): void {
    this.deps.publish({
      topic: incidentTopic(record.incident.id, 'status'),
      payload: { status: record.incident.status, createdAt: record.incident.createdAt, endedAt: record.incident.endedAt },
    });
  }
}

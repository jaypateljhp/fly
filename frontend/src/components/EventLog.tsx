import type { IncidentEvent, MarkerVersion, Message } from '@cockpit/protocol';
import { TESTIDS, eventRowTestId } from '../testids';

const LABELS: Record<string, string> = {
  'incident.started': 'started the incident',
  'incident.ended': 'ended the incident',
  'participant.joined': 'joined',
  'participant.left': 'left',
  'participant.connected': 'reconnected',
  'participant.disconnected': 'lost connection',
  'marker.created': 'placed a marker',
  'marker.updated': 'updated a marker',
  'message.sent': 'sent a message',
  'message.acked': 'acknowledged a message',
};

/** "Who / what / when / where" (FR-5.2): look up the place/content an event refers to. */
function detail(e: IncidentEvent, markers: MarkerVersion[], messages: Message[]): string | null {
  if (e.type === 'marker.created' || e.type === 'marker.updated') {
    const d = e.data as { markerId?: string; version?: number };
    const m = markers.find((mk) => mk.id === d.markerId && mk.version === d.version);
    if (!m) return null;
    const p = m.points[0];
    return `"${m.label || m.kind}" at ${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}`;
  }
  if (e.type === 'message.sent' || e.type === 'message.acked') {
    const d = e.data as { messageId?: string };
    const msg = messages.find((x) => x.id === d.messageId);
    if (!msg) return null;
    return `"${msg.text.length > 60 ? msg.text.slice(0, 57) + '…' : msg.text}"`;
  }
  return null;
}

export function EventLog({ events, markers = [], messages = [] }: { events: IncidentEvent[]; markers?: MarkerVersion[]; messages?: Message[] }) {
  const ordered = [...events].sort((a, b) => b.seq - a.seq);
  return (
    <ul className="event-log" data-testid={TESTIDS.eventLog}>
      {ordered.map((e) => {
        const extra = detail(e, markers, messages);
        return (
          <li key={e.seq} className="event-row" data-testid={eventRowTestId(e.seq)}>
            <b>{'kind' in e.actor ? 'System' : e.actor.name}</b> {LABELS[e.type] ?? e.type}
            {extra ? ` — ${extra}` : ''} · {new Date(e.at).toLocaleTimeString()}
          </li>
        );
      })}
    </ul>
  );
}

import type { IncidentEvent } from '@cockpit/protocol';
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

export function EventLog({ events }: { events: IncidentEvent[] }) {
  const ordered = [...events].sort((a, b) => b.seq - a.seq);
  return (
    <ul className="event-log" data-testid={TESTIDS.eventLog}>
      {ordered.map((e) => (
        <li key={e.seq} className="event-row" data-testid={eventRowTestId(e.seq)}>
          <b>{'kind' in e.actor ? 'System' : e.actor.name}</b> {LABELS[e.type] ?? e.type} ·{' '}
          {new Date(e.at).toLocaleTimeString()}
        </li>
      ))}
    </ul>
  );
}

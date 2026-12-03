import type { Participant } from '@cockpit/protocol';
import { TESTIDS, participantRowTestId } from '../testids';

export function ParticipantList({ participants, meId }: { participants: Participant[]; meId: string | null }) {
  const sorted = [...participants].sort((a, b) => a.joinedAt - b.joinedAt);
  return (
    <ul className="participant-list" data-testid={TESTIDS.participantList}>
      {sorted.map((p) => (
        <li key={p.id} className="participant-row" data-testid={participantRowTestId(p.id)}>
          <div className="participant-main">
            <div className="participant-name">
              {p.name}
              {p.id === meId && <span className="muted">(you)</span>}
              {p.isOwner && <span className="pill">owner</span>}
            </div>
            <div className="participant-sub">{p.role || 'no role given'}</div>
          </div>
          <span className={`pill pill-${p.status}`}>{p.status}</span>
          <span className={`pill pill-${p.connection}`}>{p.connection}</span>
        </li>
      ))}
    </ul>
  );
}

import { PARTICIPANT_POSITION_INTERVAL_MS } from '@cockpit/protocol';
import type { Participant } from '@cockpit/protocol';
import { useFreshness } from '../hooks/useFreshness';
import { FreshnessBadge } from './FreshnessBadge';
import { TESTIDS, participantRowTestId } from '../testids';

function ParticipantRow({ p, meId }: { p: Participant; meId: string | null }) {
  const positionFresh = useFreshness(p.position !== null, p.position?.updatedAt ?? null, PARTICIPANT_POSITION_INTERVAL_MS);
  return (
    <li className="participant-row" data-testid={participantRowTestId(p.id)}>
      <div className="participant-main">
        <div className="participant-name">
          {p.name}
          {p.id === meId && <span className="muted">(you)</span>}
          {p.isOwner && <span className="pill">owner</span>}
        </div>
        <div className="participant-sub">{p.role || 'no role given'}</div>
      </div>
      <FreshnessBadge state={positionFresh} testid={`${participantRowTestId(p.id)}-position-freshness`} />
      <span className={`pill pill-${p.status}`}>{p.status}</span>
      <span className={`pill pill-${p.connection}`}>{p.connection}</span>
    </li>
  );
}

export function ParticipantList({ participants, meId }: { participants: Participant[]; meId: string | null }) {
  const sorted = [...participants].sort((a, b) => a.joinedAt - b.joinedAt);
  return (
    <ul className="participant-list" data-testid={TESTIDS.participantList}>
      {sorted.map((p) => (
        <ParticipantRow key={p.id} p={p} meId={meId} />
      ))}
    </ul>
  );
}

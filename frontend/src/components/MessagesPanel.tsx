import { useState } from 'react';
import type { Message, MessageTarget, Participant } from '@cockpit/protocol';
import { ackMessage, sendMessage } from '../api/incidents';
import { TESTIDS, messageAckButtonTestId, messageRowTestId } from '../testids';

const DRONE_ROLE_RE = /drone|pilot|operator/i;

function targetLabel(to: MessageTarget, participants: Participant[]): string {
  if (to.kind === 'all') return 'Everyone';
  if (to.kind === 'participant') return participants.find((p) => p.id === to.participantId)?.name ?? 'someone';
  return `Group (${to.participantIds.length})`;
}

export function MessagesPanel({
  incidentId,
  meId,
  participants,
  messages,
  ended,
}: {
  incidentId: string;
  meId: string | null;
  participants: Participant[];
  messages: Message[];
  ended: boolean;
}) {
  const [text, setText] = useState('');
  const [to, setTo] = useState('all');
  const [urgent, setUrgent] = useState(false);
  const [droneRequest, setDroneRequest] = useState(false);
  const [sending, setSending] = useState(false);

  const ordered = [...messages].sort((a, b) => b.createdAt - a.createdAt);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meId || !text.trim() || sending) return;
    setSending(true);
    try {
      let target: MessageTarget = to === 'all' ? { kind: 'all' } : { kind: 'participant', participantId: to };
      if (droneRequest) {
        const droneTeam = participants.filter((p) => DRONE_ROLE_RE.test(p.role)).map((p) => p.id);
        target = droneTeam.length > 0 ? { kind: 'group', participantIds: droneTeam } : { kind: 'all' };
      }
      await sendMessage(incidentId, meId, target, text.trim(), urgent, droneRequest);
      setText('');
      setUrgent(false);
      setDroneRequest(false);
    } finally {
      setSending(false);
    }
  };

  const ack = (messageId: string) => {
    if (meId) void ackMessage(incidentId, meId, messageId);
  };

  return (
    <div className="panel">
      <div className="panel-title">
        <h2>Messages</h2>
      </div>
      {!ended && (
        <form className="message-compose" onSubmit={(e) => void submit(e)}>
          <input
            placeholder="Message…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid={TESTIDS.messageText}
          />
          <div className="message-compose-row">
            <select value={to} onChange={(e) => setTo(e.target.value)} data-testid={TESTIDS.messageTo}>
              <option value="all">Everyone</option>
              {participants
                .filter((p) => p.id !== meId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            <label className="muted">
              <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} data-testid={TESTIDS.messageUrgent} /> urgent
            </label>
            <label className="muted">
              <input
                type="checkbox"
                checked={droneRequest}
                onChange={(e) => setDroneRequest(e.target.checked)}
                data-testid={TESTIDS.messageDroneRequest}
              />{' '}
              to drone team
            </label>
            <button type="submit" className="btn btn-primary btn-small" disabled={sending || !text.trim()} data-testid={TESTIDS.messageSendButton}>
              Send
            </button>
          </div>
        </form>
      )}
      <ul className="message-list" data-testid={TESTIDS.messageList}>
        {ordered.map((m) => {
          const from = participants.find((p) => p.id === m.from)?.name ?? 'unknown';
          const ackCount = Object.keys(m.acks).length;
          const iAcked = meId ? !!m.acks[meId] : false;
          const showAck = m.to.kind === 'all' && meId && meId !== m.from;
          return (
            <li key={m.id} className={`message-row ${m.urgent ? 'message-urgent' : ''}`} data-testid={messageRowTestId(m.id)}>
              <div className="message-meta">
                <b>{from}</b> → {targetLabel(m.to, participants)}
                {m.urgent && <span className="pill pill-marker-danger">urgent</span>}
                {m.isDroneRequest && <span className="pill">drone request</span>}
              </div>
              <div className="message-text">{m.text}</div>
              <div className="message-footer muted">
                {new Date(m.createdAt).toLocaleTimeString()}
                {m.to.kind === 'all' && ` · ${ackCount} acknowledged`}
                {showAck && !iAcked && (
                  <button type="button" className="btn-ghost btn-small" onClick={() => ack(m.id)} data-testid={messageAckButtonTestId(m.id)}>
                    Mark received
                  </button>
                )}
                {showAck && iAcked && <span> · you acknowledged</span>}
              </div>
            </li>
          );
        })}
        {ordered.length === 0 && <li className="muted">No messages yet</li>}
      </ul>
    </div>
  );
}

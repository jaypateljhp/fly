import { useEffect } from 'react';
import { incidentTopic } from '@cockpit/protocol';
import type { Incident, IncidentEvent, MarkerVersion, Message, Participant } from '@cockpit/protocol';
import { incidentHistory } from '../api/incidents';
import { bugActive } from '../bugs';
import { socketClient } from '../socket/socket-client';
import { useIncidentStore } from '../store/incident.store';

export function useIncidentSubscriptions(incidentId: string | null): void {
  const setStatus = useIncidentStore((s) => s.setStatus);
  const setParticipants = useIncidentStore((s) => s.setParticipants);
  const setMarkers = useIncidentStore((s) => s.setMarkers);
  const setMessages = useIncidentStore((s) => s.setMessages);
  const applyEvent = useIncidentStore((s) => s.applyEvent);

  useEffect(() => {
    if (!incidentId) return undefined;
    const unsubs = [
      socketClient.subscribe(incidentTopic(incidentId, 'status'), (payload) => {
        const p = payload as Pick<Incident, 'status' | 'endedAt'>;
        setStatus(p.status, p.endedAt);
      }),
      socketClient.subscribe(incidentTopic(incidentId, 'participants'), (payload) => {
        if (Array.isArray(payload)) setParticipants(payload as Participant[]);
      }),
      socketClient.subscribe(incidentTopic(incidentId, 'markers'), (payload) => {
        if (Array.isArray(payload)) setMarkers(payload as MarkerVersion[]);
      }),
      socketClient.subscribe(incidentTopic(incidentId, 'messages'), (payload) => {
        if (Array.isArray(payload)) setMessages(payload as Message[]);
      }),
      socketClient.subscribe(incidentTopic(incidentId, 'events'), (payload) => {
        applyEvent(payload as IncidentEvent);
      }),
    ];

    // `events` is deliberately not retained (see docs/notes/starter-kit.md), so a client can
    // only receive one it was already subscribed to when published. The server generates and
    // publishes a client's own `participant.connected` event the instant it identifies — before
    // that same client's Subscribe message for `events` can possibly have reached the server
    // (it requires a round trip after the client's own `connect` fires). That event would be
    // silently missed by exactly the client it's about, every single time. Re-syncing history
    // on every (re)connect closes that window — applyEvent already dedupes by seq, so this is
    // also what makes reconnect recovery not duplicate anything already seen.
    const unsubStatus = socketClient.onStatus((status) => {
      if (status !== 'connected') return;
      // `marker-lost-on-reconnect`: skip the catch-up resync, reverting to the old (broken)
      // behaviour where anything missed during a disconnect window — a marker someone else
      // placed while you were offline, for instance — never arrives.
      void bugActive('marker-lost-on-reconnect').then((broken) => {
        if (broken) return;
        void incidentHistory(incidentId)
          .then((h) => {
            for (const e of h.events) applyEvent(e);
          })
          .catch(() => undefined);
      });
    });

    return () => {
      for (const u of unsubs) u();
      unsubStatus();
    };
  }, [incidentId, setStatus, setParticipants, setMarkers, setMessages, applyEvent]);
}

import { useEffect } from 'react';
import { incidentTopic } from '@cockpit/protocol';
import type { Incident, IncidentEvent, MarkerVersion, Message, Participant } from '@cockpit/protocol';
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
    return () => {
      for (const u of unsubs) u();
    };
  }, [incidentId, setStatus, setParticipants, setMarkers, setMessages, applyEvent]);
}

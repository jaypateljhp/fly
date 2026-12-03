import { create } from 'zustand';
import type { Incident, IncidentEvent, Participant } from '@cockpit/protocol';

export interface Me {
  participantId: string;
  sessionToken: string;
}

export interface IncidentState {
  incident: Incident | null;
  me: Me | null;
  participants: Participant[];
  events: IncidentEvent[];
  placingSelf: boolean;
  setIncident: (incident: Incident) => void;
  setStatus: (status: Incident['status'], endedAt: number | null) => void;
  setMe: (me: Me) => void;
  setParticipants: (participants: Participant[]) => void;
  applyEvent: (event: IncidentEvent) => void;
  setHistory: (incident: Incident, participants: Participant[], events: IncidentEvent[]) => void;
  setPlacingSelf: (v: boolean) => void;
  reset: () => void;
}

export const useIncidentStore = create<IncidentState>((set, get) => ({
  incident: null,
  me: null,
  participants: [],
  events: [],
  placingSelf: false,

  setIncident(incident) {
    set({ incident });
  },

  setStatus(status, endedAt) {
    const incident = get().incident;
    if (!incident) return;
    set({ incident: { ...incident, status, endedAt } });
  },

  setMe(me) {
    set({ me });
  },

  setParticipants(participants) {
    set({ participants });
  },

  applyEvent(event) {
    set((s) => {
      if (s.events.some((e) => e.seq === event.seq)) return s; // de-dupe on reconnect, by seq
      const events = [...s.events, event].sort((a, b) => a.seq - b.seq);
      return { events };
    });
  },

  setHistory(incident, participants, events) {
    set({ incident, participants, events });
  },

  setPlacingSelf(v) {
    set({ placingSelf: v });
  },

  reset() {
    set({ incident: null, me: null, participants: [], events: [], placingSelf: false });
  },
}));

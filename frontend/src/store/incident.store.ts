import { create } from 'zustand';
import type { Incident, IncidentEvent, MarkerKind, MarkerPoint, MarkerVersion, Message, Participant } from '@cockpit/protocol';

export interface Me {
  participantId: string;
  sessionToken: string;
}

export interface PlacingMarker {
  kind: MarkerKind;
  points: MarkerPoint[];
  editingId?: string; // present when redrawing an existing marker (creates a new version)
}

export interface IncidentState {
  incident: Incident | null;
  me: Me | null;
  participants: Participant[];
  markers: MarkerVersion[];
  messages: Message[];
  events: IncidentEvent[];
  placingSelf: boolean;
  placingMarker: PlacingMarker | null;
  setIncident: (incident: Incident) => void;
  setStatus: (status: Incident['status'], endedAt: number | null) => void;
  setMe: (me: Me) => void;
  setParticipants: (participants: Participant[]) => void;
  setMarkers: (markers: MarkerVersion[]) => void;
  setMessages: (messages: Message[]) => void;
  applyEvent: (event: IncidentEvent) => void;
  setHistory: (incident: Incident, participants: Participant[], markers: MarkerVersion[], messages: Message[], events: IncidentEvent[]) => void;
  setPlacingSelf: (v: boolean) => void;
  startPlacingMarker: (kind: MarkerKind, editingId?: string) => void;
  addMarkerPoint: (p: MarkerPoint) => void;
  cancelPlacingMarker: () => void;
  reset: () => void;
}

export const useIncidentStore = create<IncidentState>((set, get) => ({
  incident: null,
  me: null,
  participants: [],
  markers: [],
  messages: [],
  events: [],
  placingSelf: false,
  placingMarker: null,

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

  setMarkers(markers) {
    set({ markers });
  },

  setMessages(messages) {
    set({ messages });
  },

  applyEvent(event) {
    set((s) => {
      if (s.events.some((e) => e.seq === event.seq)) return s; // de-dupe on reconnect, by seq
      const events = [...s.events, event].sort((a, b) => a.seq - b.seq);
      return { events };
    });
  },

  setHistory(incident, participants, markers, messages, events) {
    set({ incident, participants, markers, messages, events });
  },

  setPlacingSelf(v) {
    set({ placingSelf: v });
  },

  startPlacingMarker(kind, editingId) {
    set({ placingMarker: { kind, points: [], editingId } });
  },

  addMarkerPoint(p) {
    set((s) => (s.placingMarker ? { placingMarker: { ...s.placingMarker, points: [...s.placingMarker.points, p] } } : s));
  },

  cancelPlacingMarker() {
    set({ placingMarker: null });
  },

  reset() {
    set({ incident: null, me: null, participants: [], markers: [], messages: [], events: [], placingSelf: false, placingMarker: null });
  },
}));

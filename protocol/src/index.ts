export const ORG_ID = 'flytbase';

export type FlightStatus = 'standby' | 'taking_off' | 'in_flight' | 'landing';

export type DroneAttribute =
  | 'heartbeat'
  | 'global_position'
  | 'attitude'
  | 'battery'
  | 'flight_status'
  | 'alerts'
  | 'video';

export type DockAttribute = 'heartbeat' | 'dock';

export type TelemetryAttribute = DroneAttribute | DockAttribute;

export const DRONE_ATTRIBUTES: DroneAttribute[] = [
  'heartbeat',
  'global_position',
  'attitude',
  'battery',
  'flight_status',
  'alerts',
  'video',
];

export const DOCK_ATTRIBUTES: DockAttribute[] = ['heartbeat', 'dock'];

export function topic(orgId: string, deviceId: string, attribute: TelemetryAttribute): string {
  return `${orgId}/${deviceId}/telemetry/${attribute}`;
}

export interface ParsedTopic {
  orgId: string;
  deviceId: string;
  attribute: TelemetryAttribute;
}

export function parseTopic(t: string): ParsedTopic | null {
  const parts = t.split('/');
  if (parts.length !== 4 || parts[2] !== 'telemetry') return null;
  return { orgId: parts[0], deviceId: parts[1], attribute: parts[3] as TelemetryAttribute };
}

export interface HeartbeatPayload {
  connected: boolean;
  system_time: number;
  device_heartbeat_timestamp: number;
}

export interface GlobalPositionPayload {
  position: {
    latitude: number;
    longitude: number;
    height: number;
    elevation: number;
    gps_satellites: number;
  };
  speed: { horizontal: number; vertical: number };
  home_position: { latitude: number; longitude: number; distance: number };
  timestamp: number;
}

export interface AttitudePayload {
  roll: number;
  pitch: number;
  yaw: number;
}

export interface BatteryPayload {
  percent: number;
  voltage: number;
  temperature: number;
  remaining_flight_time: number;
}

export interface FlightStatusPayload {
  flight_status: FlightStatus;
  mode: 'auto' | 'manual';
  in_air: boolean;
  armed: boolean;
}

export interface AlertPayload {
  level: 'info' | 'warning' | 'error';
  code: string;
  message: string;
  timestamp: number;
}

export interface VideoPayload {
  enabled: boolean;
  url: string | null;
}

export type DockStatus = 'closed' | 'opening' | 'open' | 'closing';

export interface DockPayload {
  status: DockStatus;
  dock_location: { latitude: number; longitude: number; altitude: number };
  weather: {
    temperature: number;
    humidity: number;
    rainfall: number;
    wind: { speed: number; direction: number };
  };
}

export type CommandType = 'takeoff' | 'land';

export interface Command {
  deviceId: string;
  type: CommandType;
}

export interface CommandAck {
  ok: boolean;
  error?: string;
}

export interface SimControl {
  action: 'start' | 'stop' | 'reset';
  speed?: number;
}

export interface VideoControl {
  action: 'start' | 'stop';
  deviceId?: string;
}

export interface DeviceInfo {
  id: string;
  type: 'drone' | 'dock';
  name: string;
  dockId?: string;
  droneId?: string;
}

export interface DroneSnapshot {
  id: string;
  status: FlightStatus;
  latitude: number;
  longitude: number;
  height: number;
  heading: number;
  battery: number;
}

export interface SimSnapshot {
  running: boolean;
  speed: number;
  tick: number;
  drones: Record<string, DroneSnapshot>;
}

export const DEVICES_TOPIC = 'devices';

export interface AddDroneRequest {
  name?: string;
  latitude?: number;
  longitude?: number;
}

export interface PublishMessage {
  topic: string;
  payload: unknown;
}

export const CLIENT_EVENTS = {
  SUBSCRIBE: 'Subscribe',
  UNSUBSCRIBE: 'Unsubscribe',
  COMMAND: 'command',
} as const;

export const SIM_EVENTS = {
  PUBLISH: 'publish',
} as const;

export type FaultKind =
  | 'socket-kick'
  | 'socket-refuse'
  | 'socket-delay'
  | 'socket-drop'
  | 'sim-offline'
  | 'video-freeze'
  | 'video-stutter'
  | 'video-degrade'
  | 'video-flicker';

export const FAULT_KINDS: FaultKind[] = [
  'socket-kick',
  'socket-refuse',
  'socket-delay',
  'socket-drop',
  'sim-offline',
  'video-freeze',
  'video-stutter',
  'video-degrade',
  'video-flicker',
];

export interface FaultRequest {
  kind: FaultKind;
  /** Video faults only: one drone, or every drone when omitted. */
  deviceId?: string;
  /** How long the fault stays active. Omitted = until cleared (kick is instantaneous). */
  seconds?: number;
  /** socket-delay: milliseconds; socket-drop: percent 0..100; video-flicker: restart period in seconds. */
  value?: number;
}

export interface ActiveFault {
  kind: FaultKind;
  deviceId?: string;
  /** Epoch ms when it clears itself, or null when it stays until cleared. */
  until: number | null;
  value?: number;
}

// ---- Incident response ----
// Everything below is additive to the starter kit above: incidents, participants
// and the append-only event log. See docs/design/product.md for the reasoning.

export interface Incident {
  id: string; // also the join token (docs/design/product.md §3)
  title: string;
  status: 'active' | 'ended';
  createdAt: number;
  endedAt: number | null;
  ownerParticipantId: string;
}

export interface Participant {
  id: string;
  incidentId: string;
  name: string;
  role: string;
  isOwner: boolean;
  status: 'joined' | 'left';
  connection: 'connected' | 'disconnected';
  joinedAt: number;
  leftAt: number | null;
  lastSeenAt: number;
  position: { latitude: number; longitude: number; updatedAt: number } | null;
}

export type IncidentEventType =
  | 'incident.started'
  | 'incident.ended'
  | 'participant.joined'
  | 'participant.left'
  | 'participant.connected'
  | 'participant.disconnected'
  | 'marker.created'
  | 'marker.updated'
  | 'message.sent'
  | 'message.acked';

export type EventActor = { participantId: string; name: string } | { kind: 'system' };

export interface IncidentEvent {
  seq: number;
  incidentId: string;
  at: number;
  actor: EventActor;
  type: IncidentEventType;
  data: unknown;
}

export type MarkerKind = 'point' | 'line' | 'area';
export type MarkerStyle = 'info' | 'warning' | 'danger';

export interface MarkerPoint {
  latitude: number;
  longitude: number;
}

export interface MarkerVersion {
  id: string; // stable across edits
  version: number; // 1, 2, 3…
  incidentId: string;
  kind: MarkerKind;
  points: MarkerPoint[]; // 1 for point, 2+ for line/area
  label: string;
  style: MarkerStyle;
  createdBy: string; // participant id
  createdAt: number;
  replacedAt: number | null; // set the instant a newer version of the same id exists
}

export type MessageTarget =
  | { kind: 'all' }
  | { kind: 'participant'; participantId: string }
  | { kind: 'group'; participantIds: string[] };

export type MessageRef =
  | { kind: 'marker'; id: string }
  | { kind: 'drone'; id: string }
  | { kind: 'position'; latitude: number; longitude: number };

export interface Message {
  id: string;
  incidentId: string;
  from: string; // participant id
  to: MessageTarget;
  text: string;
  urgent: boolean;
  isDroneRequest: boolean;
  refersTo?: MessageRef;
  createdAt: number;
  acks: Record<string, number>; // participantId -> ack timestamp
}

export interface IncidentHistory {
  incident: Incident;
  participants: Participant[];
  markers: MarkerVersion[]; // full history, including superseded versions
  messages: Message[];
  events: IncidentEvent[];
}

export function incidentTopic(incidentId: string, part: 'status' | 'participants' | 'markers' | 'messages' | 'events'): string {
  return `incident/${incidentId}/${part}`;
}

export interface CreateIncidentRequest {
  title?: string;
  name: string;
  role?: string;
}

export interface CreateIncidentResponse {
  incident: Incident;
  participant: Participant;
  sessionToken: string;
}

export interface JoinIncidentRequest {
  name: string;
  role?: string;
  sessionToken?: string;
}

export interface JoinIncidentResponse {
  participant: Participant;
  sessionToken: string;
}

// ---- Freshness (§8.1) ----
// One pure function, used identically by backend and frontend. See
// docs/design/product.md §5 for the full reasoning and threshold table.

export type FreshnessState = 'live' | 'delayed' | 'stale' | 'disconnected' | 'unavailable';

export interface FreshnessInput {
  /** The viewer's own link to the data source right now. */
  myConnection: 'connected' | 'connecting' | 'reconnecting' | 'disconnected';
  /** Has this value/stream ever arrived at all for this device? */
  everReceived: boolean;
  /** Local wall-clock ms of the last receipt — never a payload's own timestamp (see docs/design/product.md §5). */
  lastUpdateAt: number | null;
  /** Nominal update interval for this feed; live/delayed/stale thresholds are derived from it. */
  expectedIntervalMs: number;
  now: number;
}

export function computeFreshness(input: FreshnessInput): FreshnessState {
  if (!input.everReceived) return 'unavailable';
  if (input.myConnection !== 'connected') return 'disconnected';
  const age = input.now - (input.lastUpdateAt ?? input.now);
  if (age <= input.expectedIntervalMs * 3) return 'live';
  if (age <= input.expectedIntervalMs * 8) return 'delayed';
  return 'stale';
}

/** Nominal update interval (ms) for each telemetry attribute, per docs/design/product.md §5. */
export const FRESHNESS_INTERVAL_MS: Partial<Record<TelemetryAttribute, number>> = {
  heartbeat: 1000,
  battery: 1000,
  flight_status: 1000,
  dock: 1000,
  global_position: 500,
  attitude: 500,
};

export const PARTICIPANT_POSITION_INTERVAL_MS = 5000;
export const VIDEO_FRAME_INTERVAL_MS = 1000;

// ---- Bug injection (Phase 8) ----
// Each one is a small, individually-guarded change to otherwise-correct behaviour, switched
// on via the BUGS env var (comma-separated) or at runtime through /api/control/bugs — the
// same pattern as fault injection. See docs/agent-log.md for what each one does and why.

export type BugKind =
  | 'double-join'
  | 'stale-as-live'
  | 'marker-lost-on-reconnect'
  | 'ended-link-still-works'
  | 'history-wrong-order';

export const BUG_KINDS: BugKind[] = [
  'double-join',
  'stale-as-live',
  'marker-lost-on-reconnect',
  'ended-link-still-works',
  'history-wrong-order',
];

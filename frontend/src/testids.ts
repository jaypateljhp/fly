export const TESTIDS = {
  socketStatus: 'socket-status',
  mapCanvas: 'map-canvas',
  mapViewToggle: 'map-view-toggle',
  mapView2d: 'map-view-2d',
  mapView3d: 'map-view-3d',
  telemetryBattery: 'telemetry-battery',
  telemetryAltRlt: 'telemetry-alt-rlt',
  telemetryAltAgl: 'telemetry-alt-agl',
  telemetryAltAsl: 'telemetry-alt-asl',
  telemetryHSpeed: 'telemetry-hspeed',
  telemetryVSpeed: 'telemetry-vspeed',
  telemetryWind: 'telemetry-wind',
  telemetryHomeDistance: 'telemetry-home-distance',
  telemetryHeading: 'telemetry-heading',
  statusFlight: 'status-flight',
  videoPlayer: 'video-player',
  videoState: 'video-state',
  alertToast: 'alert-toast',

  // Incident home (create)
  homeTitleInput: 'home-title-input',
  homeNameInput: 'home-name-input',
  homeRoleInput: 'home-role-input',
  homeCreateButton: 'home-create-button',
  homeError: 'home-error',

  // Incident join
  joinNameInput: 'join-name-input',
  joinRoleInput: 'join-role-input',
  joinButton: 'join-button',
  joinError: 'join-error',

  // Incident page
  incidentStatus: 'incident-status',
  incidentTitle: 'incident-title',
  incidentDuration: 'incident-duration',
  incidentJoinUrl: 'incident-join-url',
  leaveButton: 'leave-button',
  endButton: 'end-button',
  setLocationButton: 'set-location-button',
  participantList: 'participant-list',
  eventLog: 'event-log',
} as const;

export const deviceRowTestId = (id: string) => `device-row-${id}`;
export const participantRowTestId = (id: string) => `participant-row-${id}`;
export const eventRowTestId = (seq: number) => `event-row-${seq}`;

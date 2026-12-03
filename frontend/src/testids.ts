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
  exportButton: 'export-button',
  endedBanner: 'ended-banner',
  leaveButton: 'leave-button',
  endButton: 'end-button',
  setLocationButton: 'set-location-button',
  participantList: 'participant-list',
  eventLog: 'event-log',

  // Markers
  markerPointButton: 'marker-point-button',
  markerLineButton: 'marker-line-button',
  markerAreaButton: 'marker-area-button',
  markerFinishButton: 'marker-finish-button',
  markerCancelButton: 'marker-cancel-button',
  markerStyleSelect: 'marker-style-select',
  markerList: 'marker-list',

  // Messages
  messageText: 'message-text',
  messageTo: 'message-to',
  messageUrgent: 'message-urgent',
  messageDroneRequest: 'message-drone-request',
  messageSendButton: 'message-send-button',
  messageList: 'message-list',
} as const;

export const deviceRowTestId = (id: string) => `device-row-${id}`;
export const participantRowTestId = (id: string) => `participant-row-${id}`;
export const eventRowTestId = (seq: number) => `event-row-${seq}`;
export const markerRowTestId = (id: string) => `marker-row-${id}`;
export const messageRowTestId = (id: string) => `message-row-${id}`;
export const messageAckButtonTestId = (id: string) => `message-ack-${id}`;

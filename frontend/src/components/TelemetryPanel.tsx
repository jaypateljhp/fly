import { FRESHNESS_INTERVAL_MS } from '@cockpit/protocol';
import { useTelemetryStore } from '../store/telemetry.store';
import { useFreshness } from '../hooks/useFreshness';
import { FreshnessBadge } from './FreshnessBadge';
import { TESTIDS } from '../testids';

const WIND_DIRS = ['N/A', 'calm', 'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function fmt(v: number | undefined, unit: string, digits = 1): string {
  return v === undefined || Number.isNaN(v) ? '—' : `${v.toFixed(digits)} ${unit}`;
}

function windLabel(dir: number | undefined): string {
  if (dir === undefined) return '';
  return WIND_DIRS[dir + 1] ?? '';
}

export function TelemetryPanel() {
  const selected = useTelemetryStore((s) => s.selectedDeviceId);
  const devices = useTelemetryStore((s) => s.devices);
  const data = useTelemetryStore((s) => s.data);

  const receivedAt = useTelemetryStore((s) => s.receivedAt);

  const device = devices.find((d) => d.id === selected);
  const droneId = device?.type === 'drone' ? device.id : device?.droneId;
  const dockId = device?.type === 'dock' ? device.id : device?.dockId;
  const drone = droneId ? data[droneId] : undefined;
  const dock = dockId ? data[dockId]?.dock : undefined;
  const pos = drone?.global_position;
  const wind = dock?.weather.wind;
  const status = drone?.flight_status?.flight_status ?? 'unknown';

  const positionAt = droneId ? (receivedAt[droneId]?.global_position ?? null) : null;
  const attitudeAt = droneId ? (receivedAt[droneId]?.attitude ?? null) : null;
  const batteryAt = droneId ? (receivedAt[droneId]?.battery ?? null) : null;
  const dockAt = dockId ? (receivedAt[dockId]?.dock ?? null) : null;

  const positionFresh = useFreshness(positionAt !== null, positionAt, FRESHNESS_INTERVAL_MS.global_position!);
  const attitudeFresh = useFreshness(attitudeAt !== null, attitudeAt, FRESHNESS_INTERVAL_MS.attitude!);
  const batteryFresh = useFreshness(batteryAt !== null, batteryAt, FRESHNESS_INTERVAL_MS.battery!);
  const dockFresh = useFreshness(dockAt !== null, dockAt, FRESHNESS_INTERVAL_MS.dock!);

  const rows: Array<{ label: string; value: string; testid: string; freshness: ReturnType<typeof useFreshness> }> = [
    { label: 'Battery', value: fmt(drone?.battery?.percent, '%', 0), testid: TESTIDS.telemetryBattery, freshness: batteryFresh },
    { label: 'Altitude RLT', value: fmt(pos?.position.height, 'm'), testid: TESTIDS.telemetryAltRlt, freshness: positionFresh },
    { label: 'Altitude AGL', value: fmt(pos?.position.height, 'm'), testid: TESTIDS.telemetryAltAgl, freshness: positionFresh },
    { label: 'Altitude ASL', value: fmt(pos?.position.elevation, 'm'), testid: TESTIDS.telemetryAltAsl, freshness: positionFresh },
    { label: 'H-Speed', value: fmt(pos?.speed.horizontal, 'm/s'), testid: TESTIDS.telemetryHSpeed, freshness: positionFresh },
    { label: 'V-Speed', value: fmt(pos?.speed.vertical, 'm/s'), testid: TESTIDS.telemetryVSpeed, freshness: positionFresh },
    { label: 'Heading', value: fmt(drone?.attitude?.yaw, '°', 0), testid: TESTIDS.telemetryHeading, freshness: attitudeFresh },
    {
      label: 'Wind',
      value: wind ? `${windLabel(wind.direction)} ${wind.speed.toFixed(1)} m/s` : '—',
      testid: TESTIDS.telemetryWind,
      freshness: dockFresh,
    },
    {
      label: 'Dist. from home',
      value: fmt(pos?.home_position.distance, 'm', 0),
      testid: TESTIDS.telemetryHomeDistance,
      freshness: positionFresh,
    },
  ];

  return (
    <section className="panel">
      <h2 className="panel-title">
        <span>Drone Telemetry{device ? ` · ${device.name}` : ''}</span>
        <span data-testid={TESTIDS.statusFlight} className={`pill pill-${status}`}>
          {status}
        </span>
      </h2>
      <dl className="telemetry">
        {rows.map((r) => (
          <div key={r.testid} className="telemetry-row">
            <FreshnessBadge state={r.freshness} testid={`${r.testid}-freshness`} className="freshness-badge-inline" />
            <dt>{r.label}</dt>
            <dd data-testid={r.testid}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

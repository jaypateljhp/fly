import { FRESHNESS_INTERVAL_MS } from '@cockpit/protocol';
import type { DeviceInfo } from '@cockpit/protocol';
import { useTelemetryStore } from '../store/telemetry.store';
import { useFreshness } from '../hooks/useFreshness';
import { FreshnessBadge } from './FreshnessBadge';
import { deviceRowTestId } from '../testids';

function DeviceRow({
  drone,
  dock,
  selected,
  onClick,
}: {
  drone: DeviceInfo;
  dock: DeviceInfo | undefined;
  selected: boolean;
  onClick: () => void;
}) {
  const data = useTelemetryStore((s) => s.data[drone.id]);
  const heartbeatAt = useTelemetryStore((s) => s.receivedAt[drone.id]?.heartbeat ?? null);
  const dockData = useTelemetryStore((s) => (dock ? s.data[dock.id] : undefined));
  const flight = data?.flight_status?.flight_status;
  const dockStatus = dockData?.dock?.status;
  const freshness = useFreshness(heartbeatAt !== null, heartbeatAt, FRESHNESS_INTERVAL_MS.heartbeat!);

  return (
    <li data-testid={deviceRowTestId(drone.id)} className={`device-row ${selected ? 'selected' : ''}`} onClick={onClick}>
      <div className="device-main">
        <span className="device-name">{drone.name}</span>
        {dock && <span className="device-sub">{dock.name}</span>}
      </div>
      <div className="device-pills">
        <FreshnessBadge state={freshness} testid={`${deviceRowTestId(drone.id)}-freshness`} />
        {dock && <span className={`pill pill-${dockStatus ?? 'unknown'}`}>dock {dockStatus ?? '—'}</span>}
        <span className={`pill pill-${flight ?? 'unknown'}`}>{flight ?? '—'}</span>
      </div>
    </li>
  );
}

/** One row per drone, with its dock folded in: this is what an operator thinks of as "a site". */
export function DeviceList() {
  const devices = useTelemetryStore((s) => s.devices);
  const selected = useTelemetryStore((s) => s.selectedDeviceId);
  const select = useTelemetryStore((s) => s.select);
  const panTo = useTelemetryStore((s) => s.panTo);
  const docks = new Map<string, DeviceInfo>(devices.filter((d) => d.type === 'dock').map((d) => [d.id, d]));
  const drones = devices.filter((d) => d.type === 'drone');

  return (
    <section className="panel">
      <h2>Devices</h2>
      <ul className="device-list">
        {drones.map((drone) => (
          <DeviceRow
            key={drone.id}
            drone={drone}
            dock={drone.dockId ? docks.get(drone.dockId) : undefined}
            selected={selected === drone.id}
            onClick={() => {
              select(drone.id);
              panTo(drone.id);
            }}
          />
        ))}
        {drones.length === 0 && <li className="muted">No drones yet — add one from the control dashboard</li>}
      </ul>
    </section>
  );
}

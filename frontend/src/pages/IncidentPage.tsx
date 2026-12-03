import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DEVICES_TOPIC } from '@cockpit/protocol';
import type { DeviceInfo } from '@cockpit/protocol';
import { apiFetch } from '../api/client';
import { config } from '../config';
import { endIncident, incidentHistory, joinIncident, leaveIncident, updateMyPosition } from '../api/incidents';
import { bugActive } from '../bugs';
import { clearSession, loadSession, saveSession } from '../session';
import { socketClient } from '../socket/socket-client';
import { useDeviceSubscriptions } from '../hooks/useDeviceSubscriptions';
import { useIncidentSubscriptions } from '../hooks/useIncidentSubscriptions';
import { useIncidentStore } from '../store/incident.store';
import { useTelemetryStore } from '../store/telemetry.store';
import { ParticipantList } from '../components/ParticipantList';
import { MarkersPanel } from '../components/MarkersPanel';
import { MessagesPanel } from '../components/MessagesPanel';
import { EventLog } from '../components/EventLog';
import { SocketBadge } from '../components/SocketBadge';
import { DeviceList } from '../components/DeviceList';
import { TelemetryPanel } from '../components/TelemetryPanel';
import { VideoTile } from '../components/VideoTile';
import { AlertToasts } from '../components/AlertToasts';
import { TESTIDS } from '../testids';

const CesiumMap = lazy(() => import('../components/CesiumMap').then((m) => ({ default: m.CesiumMap })));

type Phase = 'loading' | 'join' | 'ready' | 'error';

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
}

export function IncidentPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const incidentId = token ?? '';

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [joining, setJoining] = useState(false);
  const [doubleJoinBug, setDoubleJoinBug] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    void bugActive('double-join').then(setDoubleJoinBug);
  }, []);

  const incident = useIncidentStore((s) => s.incident);
  const me = useIncidentStore((s) => s.me);
  const participants = useIncidentStore((s) => s.participants);
  const markers = useIncidentStore((s) => s.markers);
  const messages = useIncidentStore((s) => s.messages);
  const events = useIncidentStore((s) => s.events);
  const placingSelf = useIncidentStore((s) => s.placingSelf);
  const setMe = useIncidentStore((s) => s.setMe);
  const setHistory = useIncidentStore((s) => s.setHistory);
  const setPlacingSelf = useIncidentStore((s) => s.setPlacingSelf);
  const reset = useIncidentStore((s) => s.reset);

  const devices = useTelemetryStore((s) => s.devices);
  const setDevices = useTelemetryStore((s) => s.setDevices);

  // Tick every second so the running duration stays live without a socket event.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Bootstrap: resume a stored session if we have one for this incident, else ask to join.
  useEffect(() => {
    let cancelled = false;
    reset();
    setPhase('loading');
    (async () => {
      try {
        const history = await incidentHistory(incidentId);
        if (cancelled) return;
        setHistory(history.incident, history.participants, history.markers, history.messages, history.events);
        const stored = loadSession(incidentId);
        if (stored && history.participants.some((p) => p.id === stored.participantId)) {
          setMe(stored);
          setPhase('ready');
        } else if (history.incident.status === 'ended') {
          // Joining a closed incident is rejected (nothing to join live) — but a reviewer who
          // was never a participant still needs to see the read-only record via the same link.
          setPhase('ready');
        } else {
          setPhase('join');
        }
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message);
          setPhase('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [incidentId, reset, setHistory, setMe]);

  // Once identified, connect the socket (carries the session token) and pick up drone data + our own position.
  useEffect(() => {
    if (!me) return undefined;
    socketClient.connect(config.apiUrl, config.orgId, me.sessionToken);
    const unsubscribeDevices = socketClient.subscribe(DEVICES_TOPIC, (payload) => {
      if (Array.isArray(payload)) setDevices(payload as DeviceInfo[]);
    });
    apiFetch<{ devices: DeviceInfo[] }>('/api/devices')
      .then((res) => {
        if (useTelemetryStore.getState().devices.length === 0) setDevices(res.devices);
      })
      .catch(() => undefined);

    let watchId: number | null = null;
    if ('geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => void updateMyPosition(incidentId, me.participantId, pos.coords.latitude, pos.coords.longitude).catch(() => undefined),
        () => undefined, // no permission / no real GPS — manual placement still works
        { enableHighAccuracy: false, maximumAge: 10000, timeout: 5000 },
      );
    }

    return () => {
      unsubscribeDevices();
      socketClient.disconnect();
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [me, incidentId, setDevices]);

  useIncidentSubscriptions(me ? incidentId : null);
  useDeviceSubscriptions(devices, config.orgId);

  // Stable identity across re-renders: CesiumMap's setup effect depends on this prop and
  // tears down/recreates the whole viewer whenever it changes — a new inline function on
  // every render (every message, every position tick) would reset the camera constantly.
  const handlePlaceSelf = useCallback(
    (lat: number, lon: number) => {
      if (me) void updateMyPosition(incidentId, me.participantId, lat, lon).catch(() => undefined);
    },
    [incidentId, me],
  );

  const submitJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    // `double-join`: the button-disable guard below is bypassed too, so this is the only
    // thing normally stopping a fast double-click from submitting twice — matching the
    // brief's own example bug exactly ("the join button stays enabled... adds the same
    // person to the incident twice").
    if ((joining && !doubleJoinBug) || !name.trim()) return;
    setJoining(true);
    setError(null);
    try {
      const { participant, sessionToken } = await joinIncident(incidentId, name, role);
      saveSession(incidentId, { participantId: participant.id, sessionToken });
      setMe({ participantId: participant.id, sessionToken });
      setPhase('ready');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setJoining(false);
    }
  };

  const doLeave = async () => {
    if (!me) return;
    await leaveIncident(incidentId, me.participantId).catch(() => undefined);
    clearSession(incidentId);
    navigate('/');
  };

  const doEnd = async () => {
    if (!me) return;
    if (!window.confirm('End this incident for everyone? Live access stops immediately.')) return;
    await endIncident(incidentId, me.participantId).catch(() => undefined);
  };

  if (phase === 'loading') {
    return (
      <div className="auth-page">
        <div className="muted">Loading…</div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>Can&apos;t open this incident</h1>
          <div className="auth-error" data-testid={TESTIDS.joinError}>
            {error}
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'join') {
    return (
      <div className="auth-page">
        <form className="auth-card" onSubmit={submitJoin}>
          <h1>{incident?.title ?? 'Join incident'}</h1>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            Enter your name to join. No account needed.
          </p>
          <label>
            Your name
            <input value={name} onChange={(e) => setName(e.target.value)} data-testid={TESTIDS.joinNameInput} />
          </label>
          <label>
            Your role (optional)
            <input value={role} onChange={(e) => setRole(e.target.value)} data-testid={TESTIDS.joinRoleInput} />
          </label>
          {error && (
            <div className="auth-error" data-testid={TESTIDS.joinError}>
              {error}
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={joining && !doubleJoinBug} data-testid={TESTIDS.joinButton}>
            {joining ? 'Joining…' : 'Join incident'}
          </button>
        </form>
      </div>
    );
  }

  const ended = incident?.status === 'ended';
  const isOwner = !!incident && incident.ownerParticipantId === me?.participantId;
  const durationMs = incident ? (ended ? (incident.endedAt ?? Date.now()) : Date.now()) - incident.createdAt : 0;
  void tick; // re-render trigger only

  return (
    <div className="cockpit">
      <header className="cockpit-top">
        <div className="incident-top-main">
          <div className="brand" data-testid={TESTIDS.incidentTitle}>
            {incident?.title}
          </div>
          <span className={`pill ${ended ? 'pill-left' : 'pill-joined'}`} data-testid={TESTIDS.incidentStatus}>
            {incident?.status}
          </span>
          <span className="muted" data-testid={TESTIDS.incidentDuration}>
            {formatDuration(durationMs)}
          </span>
        </div>
        <div className="incident-actions top-right">
          <SocketBadge />
          <button
            type="button"
            className="btn-ghost btn-small"
            onClick={() => void navigator.clipboard?.writeText(window.location.href)}
            data-testid={TESTIDS.incidentJoinUrl}
          >
            Copy join link
          </button>
          {ended && (
            <a
              className="btn-ghost btn-small"
              href={`${config.apiUrl}/api/incidents/${incidentId}/export`}
              data-testid={TESTIDS.exportButton}
            >
              Export JSON
            </a>
          )}
          {me && (
            <button type="button" className="btn-ghost btn-small" onClick={() => void doLeave()} data-testid={TESTIDS.leaveButton}>
              Leave
            </button>
          )}
          {isOwner && !ended && (
            <button type="button" className="btn-danger btn-small" onClick={() => void doEnd()} data-testid={TESTIDS.endButton}>
              End incident
            </button>
          )}
        </div>
      </header>
      <aside className="cockpit-left">
        {ended && (
          <div className="ended-banner" data-testid={TESTIDS.endedBanner}>
            This incident has ended. Live updates have stopped.
          </div>
        )}
        <div className="panel">
          <div className="panel-title">
            <h2>Participants ({participants.length})</h2>
          </div>
          <ParticipantList participants={participants} meId={me?.participantId ?? null} />
        </div>
        <div className="panel">
          <div className="panel-title">
            <h2>Your position</h2>
          </div>
          <button
            type="button"
            className="btn btn-small"
            disabled={ended}
            onClick={() => setPlacingSelf(!placingSelf)}
            data-testid={TESTIDS.setLocationButton}
          >
            {placingSelf ? 'Click the map…' : 'Set my location'}
          </button>
        </div>
        <MarkersPanel incidentId={incidentId} meId={me?.participantId ?? null} ended={ended} />
        <MessagesPanel incidentId={incidentId} meId={me?.participantId ?? null} participants={participants} messages={messages} ended={ended} />
        <DeviceList />
        <TelemetryPanel />
        <div className="panel">
          <div className="panel-title">
            <h2>Event log</h2>
          </div>
          <EventLog events={events} markers={markers} messages={messages} />
        </div>
      </aside>
      <main className="cockpit-map">
        <Suspense fallback={<div className="map-loading">Loading map…</div>}>
          <CesiumMap onPlaceSelf={handlePlaceSelf} />
        </Suspense>
        <VideoTile />
      </main>
      <AlertToasts />
    </div>
  );
}

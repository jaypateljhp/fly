import { useEffect, useRef, useState } from 'react';
import { computeFreshness, VIDEO_FRAME_INTERVAL_MS, type FreshnessState } from '@cockpit/protocol';
import { useTelemetryStore } from '../store/telemetry.store';
import { FreshnessBadge } from './FreshnessBadge';
import { TESTIDS } from '../testids';
import { playWhep, type WhepState } from './whep';

export function VideoTile() {
  const selected = useTelemetryStore((s) => s.selectedDeviceId);
  const devices = useTelemetryStore((s) => s.devices);
  const device = devices.find((d) => d.id === selected);
  const droneId = device?.type === 'drone' ? device.id : device?.droneId;
  const video = useTelemetryStore((s) => (droneId ? s.data[droneId]?.video : undefined));
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<WhepState>('connecting');
  const [freshness, setFreshness] = useState<FreshnessState>('unavailable');

  const enabled = video?.enabled === true && !!video.url;

  useEffect(() => {
    const el = videoRef.current;
    if (!enabled || !el || !video?.url) return;
    return playWhep(video.url, el, setState);
  }, [enabled, video?.url]);

  // Freshness is judged by whether displayed frames are actually advancing, not by
  // whether the WHEP connection reports itself open — a frozen-but-connected stream
  // must degrade through delayed -> stale, never stay labelled live (§8.1, §6.6).
  useEffect(() => {
    if (!enabled) {
      setFreshness('unavailable');
      return;
    }
    if (state !== 'playing') {
      setFreshness('disconnected');
      return;
    }
    let lastTime = -1;
    let lastChangeAt = Date.now();
    const id = setInterval(() => {
      const el = videoRef.current;
      if (el && el.currentTime !== lastTime) {
        lastTime = el.currentTime;
        lastChangeAt = Date.now();
      }
      setFreshness(
        computeFreshness({
          myConnection: 'connected',
          everReceived: true,
          lastUpdateAt: lastChangeAt,
          expectedIntervalMs: VIDEO_FRAME_INTERVAL_MS,
          now: Date.now(),
        }),
      );
    }, 1000);
    return () => clearInterval(id);
  }, [enabled, state]);

  return (
    <div className="video-tile">
      <div className="video-header">
        <span>FPV {device?.name ? `· ${device.name}` : ''}</span>
        <FreshnessBadge state={freshness} testid={TESTIDS.videoState} />
      </div>
      {enabled ? (
        <video
          data-testid={TESTIDS.videoPlayer}
          data-state={state}
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="video-player"
        />
      ) : (
        <div className="video-placeholder" data-testid={TESTIDS.videoPlayer} data-state="off">
          Video off
        </div>
      )}
    </div>
  );
}

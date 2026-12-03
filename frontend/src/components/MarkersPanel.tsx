import { useState } from 'react';
import type { MarkerKind, MarkerStyle } from '@cockpit/protocol';
import { placeMarker, updateMarker } from '../api/incidents';
import { useIncidentStore } from '../store/incident.store';
import { TESTIDS, markerRowTestId } from '../testids';

const MIN_POINTS: Record<MarkerKind, number> = { point: 1, line: 2, area: 3 };

export function MarkersPanel({ incidentId, meId, ended }: { incidentId: string; meId: string | null; ended: boolean }) {
  const markers = useIncidentStore((s) => s.markers);
  const placingMarker = useIncidentStore((s) => s.placingMarker);
  const startPlacingMarker = useIncidentStore((s) => s.startPlacingMarker);
  const cancelPlacingMarker = useIncidentStore((s) => s.cancelPlacingMarker);
  const [style, setStyle] = useState<MarkerStyle>('info');

  const current = [...markers].sort((a, b) => b.createdAt - a.createdAt);
  const minPoints = placingMarker ? MIN_POINTS[placingMarker.kind] : 0;
  const canFinish = !!placingMarker && placingMarker.points.length >= minPoints;

  const finish = async () => {
    if (!placingMarker || !meId || !canFinish) return;
    const label = window.prompt(`Label for this ${placingMarker.kind}:`, '') ?? '';
    try {
      if (placingMarker.editingId) {
        await updateMarker(incidentId, meId, placingMarker.editingId, placingMarker.points, label, style);
      } else {
        await placeMarker(incidentId, meId, placingMarker.kind, placingMarker.points, label, style);
      }
    } finally {
      cancelPlacingMarker();
    }
  };

  return (
    <div className="panel">
      <div className="panel-title">
        <h2>Markers</h2>
      </div>
      {!placingMarker ? (
        <div className="marker-toolbar">
          <button type="button" className="btn btn-small" disabled={ended} onClick={() => startPlacingMarker('point')} data-testid={TESTIDS.markerPointButton}>
            + Point
          </button>
          <button type="button" className="btn btn-small" disabled={ended} onClick={() => startPlacingMarker('line')} data-testid={TESTIDS.markerLineButton}>
            + Line
          </button>
          <button type="button" className="btn btn-small" disabled={ended} onClick={() => startPlacingMarker('area')} data-testid={TESTIDS.markerAreaButton}>
            + Area
          </button>
        </div>
      ) : (
        <div className="marker-toolbar">
          <span className="muted">
            Click the map ({placingMarker.points.length}/{minPoints}+ points)
          </span>
          <select value={style} onChange={(e) => setStyle(e.target.value as MarkerStyle)} data-testid={TESTIDS.markerStyleSelect}>
            <option value="info">info</option>
            <option value="warning">warning</option>
            <option value="danger">danger</option>
          </select>
          <button type="button" className="btn btn-primary btn-small" disabled={!canFinish} onClick={() => void finish()} data-testid={TESTIDS.markerFinishButton}>
            Finish
          </button>
          <button type="button" className="btn-ghost btn-small" onClick={cancelPlacingMarker} data-testid={TESTIDS.markerCancelButton}>
            Cancel
          </button>
        </div>
      )}
      <ul className="marker-list" data-testid={TESTIDS.markerList}>
        {current.map((m) => (
          <li key={m.id} className="marker-row" data-testid={markerRowTestId(m.id)}>
            <span className={`pill pill-marker-${m.style}`}>{m.kind}</span>
            <span className="marker-label">{m.label || '(no label)'}</span>
            <span className="muted">v{m.version}</span>
            {!ended && (
              <button type="button" className="btn-ghost btn-small" onClick={() => startPlacingMarker(m.kind, m.id)}>
                Redraw
              </button>
            )}
          </li>
        ))}
        {current.length === 0 && <li className="muted">No markers yet</li>}
      </ul>
    </div>
  );
}

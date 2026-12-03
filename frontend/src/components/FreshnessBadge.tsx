import type { FreshnessState } from '@cockpit/protocol';

const LABELS: Record<FreshnessState, string> = {
  live: 'live',
  delayed: 'delayed',
  stale: 'stale',
  disconnected: 'disconnected',
  unavailable: 'unavailable',
};

export function FreshnessBadge({ state, testid, className }: { state: FreshnessState; testid?: string; className?: string }) {
  return (
    <span className={`badge freshness-${state} ${className ?? ''}`} data-testid={testid} data-freshness={state}>
      {LABELS[state]}
    </span>
  );
}

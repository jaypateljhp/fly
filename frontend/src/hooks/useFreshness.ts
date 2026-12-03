import { useEffect, useState } from 'react';
import { computeFreshness, type FreshnessState } from '@cockpit/protocol';
import { socketClient } from '../socket/socket-client';

/**
 * Re-evaluates a freshness state once a second so a value that simply stops
 * updating still visibly ages from live -> delayed -> stale, without needing
 * a new payload to trigger the re-render.
 */
export function useFreshness(everReceived: boolean, lastUpdateAt: number | null, expectedIntervalMs: number): FreshnessState {
  const [state, setState] = useState<FreshnessState>('unavailable');

  useEffect(() => {
    const evaluate = () =>
      setState(
        computeFreshness({
          myConnection: socketClient.status,
          everReceived,
          lastUpdateAt,
          expectedIntervalMs,
          now: Date.now(),
        }),
      );
    evaluate();
    const id = setInterval(evaluate, 1000);
    const unsubscribe = socketClient.onStatus(evaluate);
    return () => {
      clearInterval(id);
      unsubscribe();
    };
  }, [everReceived, lastUpdateAt, expectedIntervalMs]);

  return state;
}

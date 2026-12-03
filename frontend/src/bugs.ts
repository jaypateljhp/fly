import type { BugKind } from '@cockpit/protocol';
import { apiFetch } from './api/client';

let cached: Promise<BugKind[]> | null = null;

/** Fetched once per page load and cached — bugs don't change mid-session in normal use. */
export function activeBugs(): Promise<BugKind[]> {
  if (!cached) {
    cached = apiFetch<{ bugs: BugKind[] }>('/api/control/bugs')
      .then((r) => r.bugs)
      .catch(() => []);
  }
  return cached;
}

export async function bugActive(kind: BugKind): Promise<boolean> {
  return (await activeBugs()).includes(kind);
}

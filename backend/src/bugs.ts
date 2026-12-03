import { BUG_KINDS } from '@cockpit/protocol';
import type { BugKind } from '@cockpit/protocol';

/**
 * Which injected bugs are "on" right now. Starts from the BUGS env var (comma-separated
 * kinds) and can be overridden at runtime via POST/DELETE /api/control/bugs — same pattern
 * as fault injection, so a demo or a test script can flip one on without restarting anything.
 * The env var stays the "setting"; the runtime override is a convenience on top of it.
 */
export class BugController {
  private active: Set<BugKind>;

  constructor(private readonly envDefault: Set<BugKind>) {
    this.active = new Set(envDefault);
  }

  has(kind: BugKind): boolean {
    return this.active.has(kind);
  }

  list(): BugKind[] {
    return [...this.active];
  }

  set(kinds: BugKind[]): BugKind[] {
    this.active = new Set(kinds.filter((k) => BUG_KINDS.includes(k)));
    return this.list();
  }

  reset(): BugKind[] {
    this.active = new Set(this.envDefault);
    return this.list();
  }
}

export function parseBugsEnv(value: string | undefined): Set<BugKind> {
  const kinds = (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is BugKind => BUG_KINDS.includes(s as BugKind));
  return new Set(kinds);
}

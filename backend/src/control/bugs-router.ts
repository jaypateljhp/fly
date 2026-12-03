import { Router } from 'express';
import { BUG_KINDS } from '@cockpit/protocol';
import type { BugKind } from '@cockpit/protocol';
import type { BugController } from '../bugs.js';

/** Same shape as fault injection: GET to see what's on, POST to set it, DELETE to go back to the env var default. */
export function bugsRouter(bugs: BugController): Router {
  const r = Router();

  r.get('/bugs', (_req, res) => res.json({ bugs: bugs.list(), available: BUG_KINDS }));

  r.post('/bugs', (req, res) => {
    const body = (req.body ?? {}) as { bugs?: BugKind[] };
    if (!Array.isArray(body.bugs)) return res.status(400).json({ error: 'bugs must be an array of bug kinds' });
    res.json({ bugs: bugs.set(body.bugs) });
  });

  r.delete('/bugs', (_req, res) => res.json({ bugs: bugs.reset() }));

  return r;
}

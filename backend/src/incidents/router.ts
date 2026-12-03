import { Router } from 'express';
import type { CreateIncidentRequest, JoinIncidentRequest } from '@cockpit/protocol';
import type { IncidentStore } from './store.js';

export function incidentsRouter(store: IncidentStore): Router {
  const r = Router();

  r.post('/', (req, res) => {
    const body = (req.body ?? {}) as CreateIncidentRequest;
    if (typeof body.name !== 'string' || !body.name.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }
    const { incident, participant, sessionToken } = store.create(
      (body.title ?? '').trim() || 'Untitled incident',
      body.name.trim(),
      (body.role ?? '').trim(),
    );
    res.json({ incident, participant, sessionToken });
  });

  r.get('/:id', (req, res) => {
    const incident = store.get(req.params.id);
    if (!incident) return res.status(404).json({ error: 'not found' });
    res.json({ incident });
  });

  r.post('/:id/join', (req, res) => {
    const body = (req.body ?? {}) as JoinIncidentRequest;
    if (typeof body.name !== 'string' || !body.name.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }
    const result = store.join(req.params.id, body.name.trim(), (body.role ?? '').trim(), body.sessionToken);
    if ('error' in result) {
      return res.status(result.error === 'not found' ? 404 : 409).json({ error: result.error === 'ended' ? 'this incident has ended' : 'not found' });
    }
    res.json(result);
  });

  r.post('/:id/leave', (req, res) => {
    const { participantId } = (req.body ?? {}) as { participantId?: string };
    if (typeof participantId !== 'string') return res.status(400).json({ error: 'participantId is required' });
    const result = store.leave(req.params.id, participantId);
    if ('error' in result) return res.status(404).json(result);
    res.json(result);
  });

  r.post('/:id/end', (req, res) => {
    const { participantId } = (req.body ?? {}) as { participantId?: string };
    if (typeof participantId !== 'string') return res.status(400).json({ error: 'participantId is required' });
    const result = store.end(req.params.id, participantId);
    if ('error' in result) return res.status(403).json(result);
    res.json(result);
  });

  r.get('/:id/history', (req, res) => {
    const history = store.history(req.params.id);
    if (!history) return res.status(404).json({ error: 'not found' });
    res.json(history);
  });

  r.get('/:id/export', (req, res) => {
    const history = store.history(req.params.id);
    if (!history) return res.status(404).json({ error: 'not found' });
    res.setHeader('content-disposition', `attachment; filename="incident-${req.params.id}.json"`);
    res.json(history);
  });

  r.post('/:id/participants/:pid/position', (req, res) => {
    const { latitude, longitude } = (req.body ?? {}) as { latitude?: number; longitude?: number };
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      return res.status(400).json({ error: 'latitude and longitude are required' });
    }
    const ok = store.updatePosition(req.params.id, req.params.pid, latitude, longitude);
    if (!ok) return res.status(404).json({ error: 'not found' });
    res.json({ ok: true });
  });

  return r;
}

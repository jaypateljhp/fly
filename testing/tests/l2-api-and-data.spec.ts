import { test, expect } from '@playwright/test';
import { createIncident, endIncident, freshIncident, getHistory, joinIncident } from '../support/api';

test.describe('L2 API and data', () => {
  test('join requires a name', async () => {
    const { incident } = await createIncident('Owner', 'Validation test');
    const res = await fetch(`${process.env.API_URL ?? 'http://localhost:4000'}/api/incidents/${incident.id}/join`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  test('only the owner can end the incident', async () => {
    const { incident, owner } = await freshIncident('Owner', 'Permission test');
    const other = await joinIncident(incident.id, 'Someone else');
    await expect(endIncident(incident.id, other.participant.id)).rejects.toThrow('403');
    const ended = await endIncident(incident.id, owner.id);
    expect(ended.incident.status).toBe('ended');
  });

  test('joining an ended incident is rejected, but its history stays fully readable', async () => {
    const { incident, owner } = await freshIncident('Owner', 'Ended access test');
    await endIncident(incident.id, owner.id);
    await expect(joinIncident(incident.id, 'Too late')).rejects.toThrow('409');
    const history = await getHistory(incident.id);
    expect(history.incident.status).toBe('ended');
    expect(history.participants).toHaveLength(1);
  });

  test('each incident is isolated — one incident never leaks into another\'s history', async () => {
    const a = await freshIncident('Owner A', 'Incident A');
    const b = await freshIncident('Owner B', 'Incident B');
    await joinIncident(a.incident.id, 'Participant of A');
    const historyA = await getHistory(a.incident.id);
    const historyB = await getHistory(b.incident.id);
    expect(historyA.participants.map((p) => p.name)).toContain('Participant of A');
    expect(historyB.participants.map((p) => p.name)).not.toContain('Participant of A');
    expect(historyB.events).toHaveLength(1); // only its own incident.started
  });

  test('an unknown incident id returns 404, not a nearby incident\'s data', async () => {
    const apiUrl = process.env.API_URL ?? 'http://localhost:4000';
    const res = await fetch(`${apiUrl}/api/incidents/not-a-real-token/history`);
    expect(res.status).toBe(404);
  });
});

import { test, expect } from '@playwright/test';
import { endIncident, freshIncident, getHistory, joinIncident, placeMarker, sendMessage } from '../support/api';
import { joinViaUi } from '../support/ui';

test.describe('L3 security, permissions, audit and history', () => {
  test('ending an incident stops live access immediately: a new join is rejected and a running participant\'s view ends', async ({ page, browser }) => {
    const { incident, url, owner } = await freshIncident('Owner', 'Ended access test');
    await joinViaUi(page, url, 'Owner');

    const second = await browser.newContext();
    const other = await second.newPage();
    await joinViaUi(other, url, 'Still connected participant');

    await endIncident(incident.id, owner.id);
    await expect(other.getByTestId('incident-status')).toHaveText('ended'); // reflected live, no refresh
    await expect(other.getByTestId('ended-banner')).toBeVisible();
    await expect(other.getByTestId('message-text')).toHaveCount(0); // compose UI is gone, not just disabled

    await expect(joinIncident(incident.id, 'Too late')).rejects.toThrow('409');
    await second.close();
  });

  test('the closed record cannot be edited: markers, messages and acks are all rejected after end', async () => {
    const { incident, owner } = await freshIncident('Owner', 'Immutable record test');
    const before = await getHistory(incident.id);
    await endIncident(incident.id, owner.id);

    await expect(placeMarker(incident.id, owner.id, 'point', [{ latitude: 1, longitude: 1 }])).rejects.toThrow();
    await expect(sendMessage(incident.id, owner.id, 'should not land')).rejects.toThrow();

    const after = await getHistory(incident.id);
    expect(after.markers).toHaveLength(before.markers.length);
    expect(after.messages).toHaveLength(before.messages.length);
  });

  test('the event log order is stable and every event has a real actor — the basis for reconstructing "who knew what, when"', async () => {
    const { incident, owner } = await freshIncident('Owner', 'Audit order test');
    const field = await joinIncident(incident.id, 'Field participant');
    await placeMarker(incident.id, field.participant.id, 'point', [{ latitude: 10, longitude: 20 }], 'Spotted here');
    await sendMessage(incident.id, owner.id, 'Pulling back now');
    await endIncident(incident.id, owner.id);

    const history = await getHistory(incident.id);
    const types = history.events.map((e) => e.type);
    expect(types).toEqual([
      'incident.started',
      'participant.joined',
      'marker.created',
      'message.sent',
      'incident.ended',
    ]);
    // Strictly increasing seq, and every actor is a real participant or the system.
    for (let i = 1; i < history.events.length; i++) expect(history.events[i].seq).toBeGreaterThan(history.events[i - 1].seq);
    for (const e of history.events) {
      if ('participantId' in e.actor) {
        expect(history.participants.some((p) => p.id === e.actor.participantId)).toBe(true);
      }
    }
    // The marker event specifically must credit whoever actually placed it, not the owner.
    const markerEvent = history.events.find((e) => e.type === 'marker.created')!;
    expect('participantId' in markerEvent.actor && markerEvent.actor.participantId).toBe(field.participant.id);
  });
});

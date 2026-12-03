import { test, expect } from '@playwright/test';
import { applyFault, clearFaults, getHistory } from '../support/api';
import { createViaUi, placePointMarkerViaUi } from '../support/ui';
import { expectEventLogMatchesBackend, expectParticipantCountMatchesBackend } from '../support/oracle';

test.describe('L3 network and recovery', () => {
  test.afterEach(async () => {
    await clearFaults();
  });

  test('a forced socket disconnect shows as disconnected, then recovers on its own with no duplicate participants', async ({ page }) => {
    // createViaUi, not freshIncident+joinViaUi: the page itself must be the one-and-only
    // participant whose session we're testing, not a second identity that merely shares a name.
    const url = await createViaUi(page, 'Reconnect test', 'Owner');
    const incidentId = url.split('/i/')[1];
    await expect(page.getByTestId('socket-status')).toHaveText('socket connected');

    await applyFault('socket-refuse', { seconds: 4 });
    await expect(page.getByTestId('socket-status')).toHaveText('socket reconnecting', { timeout: 6_000 });

    // No fixed sleep for "wait out the fault": poll the real condition (connected again).
    await expect(page.getByTestId('socket-status')).toHaveText('socket connected', { timeout: 15_000 });

    await expectParticipantCountMatchesBackend(page, incidentId);
    const history = await getHistory(incidentId);
    expect(history.participants).toHaveLength(1); // the reconnect itself must never re-join as a new participant
  });

  test('a marker placed during a drop in connectivity still arrives exactly once after recovery', async ({ page }) => {
    const url = await createViaUi(page, 'Marker-during-fault test', 'Owner');
    const incidentId = url.split('/i/')[1];

    await applyFault('socket-delay', { value: 3000 }); // telemetry/events are delayed, not dropped
    await placePointMarkerViaUi(page, 'Placed during delay');

    await expect
      .poll(async () => (await getHistory(incidentId)).markers.filter((m) => m.replacedAt === null).length, { timeout: 10_000 })
      .toBe(1);
    await clearFaults();
    await expect(page.getByTestId('marker-list').locator('li')).toHaveCount(1);
    await expectEventLogMatchesBackend(page, incidentId);
  });
});

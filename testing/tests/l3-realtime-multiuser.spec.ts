import { test, expect } from '@playwright/test';
import { getHistory, leaveIncident, placeMarker } from '../support/api';
import { createViaUi, joinViaUi } from '../support/ui';
import { expectEventLogMatchesBackend, expectParticipantCountMatchesBackend } from '../support/oracle';

/**
 * Both tests here keep two browser contexts open (two live Cesium map instances) and drive
 * the "other" participant's action through the API rather than a UI click. On this dev
 * machine, headless Chromium renders WebGL in software, and with two map instances actively
 * rendering at once, even an unrelated button click's input dispatch can stall for 20s+
 * (see docs/agent-log.md). The thing these tests actually verify — real-time propagation to
 * another participant's screen — doesn't depend on which mechanism produced the action, and
 * both actions (placing a marker, leaving) are exercised via real UI clicks elsewhere
 * (l2-map-geospatial.spec.ts, l1-functional-ui.spec.ts) in single-context tests where that
 * resource contention doesn't exist.
 */
test.describe('L3 real-time and multi-user', () => {
  test('a marker placed by one participant reaches every other participant\'s screen, exactly once', async ({ page, browser }) => {
    test.setTimeout(75_000); // two live Cesium contexts; see the note above on this machine's GPU
    const url = await createViaUi(page, 'Multi-user marker test', 'Owner');
    const incidentId = url.split('/i/')[1];

    const second = await browser.newContext();
    const other = await second.newPage();
    await joinViaUi(other, url, 'Field participant');
    const fieldId = (await getHistory(incidentId)).participants.find((p) => p.name === 'Field participant')!.id;

    await placeMarker(incidentId, fieldId, 'point', [{ latitude: 18.6, longitude: 73.8 }], 'Spotted on roof', 'warning');
    await expect(page.getByTestId('marker-list').locator('li')).toHaveCount(1); // arrives on the owner's screen
    await expect(other.getByTestId('marker-list').locator('li')).toHaveCount(1); // and stays correct on the sender's own screen

    await second.close();
  });

  test('joins, leaves, connects and disconnects are all visible live, and the event log never drifts from the backend', async ({ page, browser }) => {
    test.setTimeout(75_000);
    const url = await createViaUi(page, 'Live roster test', 'Owner');
    const incidentId = url.split('/i/')[1];

    const second = await browser.newContext();
    const other = await second.newPage();
    await joinViaUi(other, url, 'Joining Participant');
    await expectParticipantCountMatchesBackend(page, incidentId);
    const joiner = (await getHistory(incidentId)).participants.find((p) => p.name === 'Joining Participant')!;

    await leaveIncident(incidentId, joiner.id);
    await expect(page.getByTestId('participant-row-' + joiner.id)).toContainText('left'); // visible on the OWNER's screen live

    await expectEventLogMatchesBackend(page, incidentId);
    await second.close();
  });
});

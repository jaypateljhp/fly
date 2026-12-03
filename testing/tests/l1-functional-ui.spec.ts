import { test, expect } from '@playwright/test';
import { freshIncident, getHistory, placeMarker } from '../support/api';
import { createViaUi, joinViaUi } from '../support/ui';
import { expectParticipantCountMatchesBackend } from '../support/oracle';

test.describe('L1 functional UI + end-to-end workflow', () => {
  test('starting an incident gives a working join link with no account for either side', async ({ page, browser }) => {
    const url = await createViaUi(page, 'L1 fire', 'Incident Owner');
    await expect(page.getByTestId('incident-title')).toHaveText('L1 fire');
    await expect(page.getByTestId('incident-status')).toHaveText('active');

    const second = await browser.newContext();
    const fieldPage = await second.newPage();
    await joinViaUi(fieldPage, url, 'Field Medic', 'Paramedic');
    await expect(fieldPage.getByTestId('participant-list').locator('li')).toHaveCount(2);
    await second.close();
  });

  test('double-clicking Join does not create two participants (button disables immediately)', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Double-click test');
    await page.goto(url);
    await page.getByTestId('join-name-input').fill('Rapid Clicker');
    // A real browser dblclick dispatches both click events back-to-back, the way a fast
    // user actually double-clicks — this is what the double-join bug (Phase 8) defeats.
    await page.getByTestId('join-button').dblclick({ force: true });
    await page.getByTestId('participant-list').waitFor();
    const incidentId = url.split('/i/')[1];
    await expectParticipantCountMatchesBackend(page, incidentId);
    const history = await getHistory(incidentId);
    expect(history.participants.filter((p) => p.status === 'joined')).toHaveLength(2); // owner + the one clicker
  });

  test('full workflow: start, join, mark a place, send a message, end, and the link still shows the record', async ({ page, browser }) => {
    // Three browser contexts, each a live Cesium/WebGL instance, closing all of them on this
    // machine's software-rendered GPU takes longer than the default budget (see docs/agent-log.md).
    test.setTimeout(90_000);
    const url = await createViaUi(page, 'Full workflow fire', 'Commander');
    const incidentId = url.split('/i/')[1];
    const ownerId = (await getHistory(incidentId)).participants.find((p) => p.isOwner)!.id;

    const second = await browser.newContext();
    const field = await second.newPage();
    await joinViaUi(field, url, 'Field Lead', 'Fire — crew lead');

    // Placed via the API rather than clicking the map: with two live Cesium instances open
    // at once (both browser contexts), this dev machine's software-rendered WebGL makes map
    // clicks genuinely slow (see docs/agent-log.md) — the map-click interaction itself is
    // already covered single-context in l2-map-geospatial.spec.ts. The point here is
    // propagation to the owner's own screen, which this still exercises for real.
    await placeMarker(incidentId, ownerId, 'point', [{ latitude: 18.56, longitude: 73.7 }], 'No-go: tank 3', 'danger');
    await expect(page.getByTestId('marker-list').locator('li')).toHaveCount(1);

    await field.getByTestId('message-text').fill('Smoke heaviest on the north side');
    await field.getByTestId('message-send-button').click();
    await expect(page.getByTestId('message-list').locator('li')).toHaveCount(1);
    // Closed as soon as we're done with it rather than left open for the rest of the test:
    // each open Cesium/WebGL context keeps rendering in the background, and this machine's
    // software-rendered GPU makes closing several long-lived contexts at once very slow
    // (see docs/agent-log.md) — closing promptly keeps at most two contexts live at a time.
    await second.close();

    page.once('dialog', (d) => d.accept());
    await page.getByTestId('end-button').click();
    await expect(page.getByTestId('incident-status')).toHaveText('ended');

    // A third visitor, never a participant, should see the closed record directly.
    const third = await browser.newContext();
    const reviewer = await third.newPage();
    await reviewer.goto(url);
    await expect(reviewer.getByTestId('incident-status')).toHaveText('ended');
    await expect(reviewer.getByTestId('marker-list').locator('li')).toHaveCount(1);
    await expect(reviewer.getByTestId('message-list').locator('li')).toHaveCount(1);
    await expect(reviewer.getByTestId('join-name-input')).toHaveCount(0);
    expect(ownerId).toBeTruthy();

    await third.close();
  });
});

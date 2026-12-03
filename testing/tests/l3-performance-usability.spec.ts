import { test, expect } from '@playwright/test';
import { freshIncident } from '../support/api';

/**
 * Scoped down deliberately: this is a sanity check that the golden path stays fast and that
 * the key actions are reachable by an assistive-technology user (accessible name, not just a
 * testid), not a full load-test or a full WCAG audit. See docs/agent-log.md for what a longer
 * engagement would add here.
 */
test.describe('L3 performance and usability (scoped)', () => {
  test('receiving access to seeing the live incident takes well under the kind of time a phone on a mobile network can tolerate', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Time-to-live test');
    const start = Date.now();
    await page.goto(url);
    await page.getByTestId('join-name-input').fill('Field user');
    await page.getByTestId('join-button').click();
    await page.getByTestId('map-canvas').waitFor();
    await expect(page.getByTestId('socket-status')).toHaveText('socket connected');
    expect(Date.now() - start).toBeLessThan(8_000);
  });

  test('the key actions a field user needs have a real accessible name, not just a visual label', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Accessibility test');
    await page.goto(url);
    await page.getByTestId('join-name-input').fill('Field user');
    await page.getByRole('button', { name: 'Join incident' }).click();
    await page.getByTestId('participant-list').waitFor();

    await expect(page.getByRole('button', { name: 'Leave' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Send$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Set my location' })).toBeVisible();
  });
});

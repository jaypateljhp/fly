import { test, expect } from '@playwright/test';
import { freshIncident, health } from '../support/api';
import { joinViaUi } from '../support/ui';

/**
 * Video needs the Docker-based MediaMTX service (see docs/notes/starter-kit.md — this dev
 * machine never had Docker available). These tests check their own precondition and skip
 * with a clear reason rather than reporting a false failure when video is simply "down" in
 * this environment. They're written to run for real wherever Docker is available.
 */
test.describe('L2 video and media', () => {
  test.beforeEach(async () => {
    const h = await health();
    test.skip(h.video !== 'up', `video service is "${h.video}" in this environment, not "up" — see docs/notes/starter-kit.md`);
  });

  test('switching the selected drone changes the video, not just the label', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Video identity test');
    await joinViaUi(page, url, 'Owner');

    await page.getByTestId('device-row-drone-1').click();
    await expect(page.getByTestId('video-state')).toHaveAttribute('data-freshness', 'live', { timeout: 15_000 });
    const srcBefore = await page.getByTestId('video-player').getAttribute('src');

    await page.getByTestId('device-row-drone-2').click();
    await expect(page.getByTestId('video-state')).toHaveAttribute('data-freshness', 'live', { timeout: 15_000 });
    const srcAfter = await page.getByTestId('video-player').getAttribute('src');
    expect(srcAfter).not.toBe(srcBefore);
  });

  test('a frozen video is never labelled live', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Frozen video test');
    await joinViaUi(page, url, 'Owner');
    await page.getByTestId('device-row-drone-1').click();
    await expect(page.getByTestId('video-state')).toHaveAttribute('data-freshness', 'live', { timeout: 15_000 });

    await fetch(`${process.env.API_URL ?? 'http://localhost:4000'}/api/control/fault`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'video-freeze', deviceId: 'drone-1', seconds: 12 }),
    });

    await expect(page.getByTestId('video-state')).not.toHaveAttribute('data-freshness', 'live', { timeout: 10_000 });
  });
});

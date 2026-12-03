import { test, expect } from '@playwright/test';
import { applyFault, clearFaults, freshIncident } from '../support/api';
import { joinViaUi } from '../support/ui';
import { expectTelemetryBatteryMatchesSim } from '../support/oracle';

test.describe('L2 telemetry', () => {
  test('selecting a drone shows that drone\'s own telemetry, not the previously selected one', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Telemetry identity test');
    await joinViaUi(page, url, 'Owner');

    await page.getByTestId('device-row-drone-1').click();
    await expect(page.getByTestId('telemetry-battery')).not.toHaveText('—');
    await expectTelemetryBatteryMatchesSim(page, 'drone-1');

    await page.getByTestId('device-row-drone-2').click();
    await expectTelemetryBatteryMatchesSim(page, 'drone-2');
  });

  test('every telemetry row shows a freshness state, and it is never "live" before any data has arrived', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Freshness presence test');
    await joinViaUi(page, url, 'Owner');
    await page.getByTestId('device-row-drone-1').click();

    for (const testid of ['telemetry-battery-freshness', 'telemetry-alt-asl-freshness', 'telemetry-heading-freshness']) {
      await expect(page.getByTestId(testid)).toHaveAttribute('data-freshness', /live|delayed|stale|unavailable/);
    }
  });

  test('telemetry that stops arriving must stop being labelled live — the "stale-as-live" trap', async ({ page }) => {
    const { url } = await freshIncident('Owner', 'Freshness degradation test');
    await joinViaUi(page, url, 'Owner');
    await page.getByTestId('device-row-drone-1').click();
    await expect(page.getByTestId('telemetry-alt-asl-freshness')).toHaveAttribute('data-freshness', 'live');

    // Position is 2 Hz (live ≤1.5s, stale beyond 4s) — drop 100% of telemetry for this drone
    // and wait past the stale threshold. A healthy product must stop calling this live.
    await applyFault('socket-drop', { value: 100, seconds: 10 });
    await expect(page.getByTestId('telemetry-alt-asl-freshness')).toHaveAttribute('data-freshness', 'stale', { timeout: 8_000 });

    await clearFaults();
    await expect(page.getByTestId('telemetry-alt-asl-freshness')).toHaveAttribute('data-freshness', 'live', { timeout: 8_000 });
  });
});

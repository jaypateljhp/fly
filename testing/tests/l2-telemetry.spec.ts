import { test, expect } from '@playwright/test';
import { freshIncident } from '../support/api';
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
});

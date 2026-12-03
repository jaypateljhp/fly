import { test, expect } from '@playwright/test';
import { freshIncident } from '../support/api';
import { joinViaUi } from '../support/ui';

test.describe('L1 responsive UI', () => {
  test('on a phone-sized viewport, the side panel stacks above the map instead of beside it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); // iPhone-class width
    const { url } = await freshIncident('Owner', 'Responsive test');
    await joinViaUi(page, url, 'Field user');

    const left = await page.locator('.cockpit-left').boundingBox();
    const map = await page.locator('.cockpit-map').boundingBox();
    expect(left, 'left panel should be visible').toBeTruthy();
    expect(map, 'map should be visible').toBeTruthy();
    // Stacked (mobile) layout: the panel sits in its own row above the map, not beside it.
    expect(left!.y + left!.height).toBeLessThanOrEqual(map!.y + 1);
  });

  test('on a desktop-sized viewport, the side panel sits beside the map, not above it', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    const { url } = await freshIncident('Owner', 'Responsive test desktop');
    await joinViaUi(page, url, 'Commander');

    const left = await page.locator('.cockpit-left').boundingBox();
    const map = await page.locator('.cockpit-map').boundingBox();
    // Side-by-side (desktop) layout: same row, panel's right edge roughly meets the map's left edge.
    expect(Math.abs(left!.y - map!.y)).toBeLessThan(10);
    expect(left!.x + left!.width).toBeLessThanOrEqual(map!.x + 1);
  });
});

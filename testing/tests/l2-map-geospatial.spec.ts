import { test, expect } from '@playwright/test';
import { freshIncident, getHistory } from '../support/api';
import { joinViaUi, placePointMarkerViaUi } from '../support/ui';
import { expectMarkerCountMatchesBackend } from '../support/oracle';

test.describe('L2 map and geospatial', () => {
  test('a marker placed on the map reaches the backend with real coordinates, not a placeholder', async ({ page }) => {
    const { incident, url } = await freshIncident('Owner', 'Marker geospatial test');
    await joinViaUi(page, url, 'Owner');

    await placePointMarkerViaUi(page, 'Staging point');
    await expectMarkerCountMatchesBackend(page, incident.id, 1);

    const history = await getHistory(incident.id);
    const marker = history.markers[0];
    expect(marker.kind).toBe('point');
    expect(marker.points).toHaveLength(1);
    // A real pick on the globe, not (0,0) or NaN from a failed unprojection.
    expect(Number.isFinite(marker.points[0].latitude)).toBe(true);
    expect(Number.isFinite(marker.points[0].longitude)).toBe(true);
    expect(marker.points[0].latitude).not.toBe(0);
  });

  test('redrawing a marker creates a new version and supersedes the old one, both kept for the record', async ({ page }) => {
    const { incident, url } = await freshIncident('Owner', 'Marker versioning test');
    await joinViaUi(page, url, 'Owner');
    await placePointMarkerViaUi(page, 'No-go zone v1');

    await page.getByRole('button', { name: 'Redraw' }).click();
    await page.getByTestId('map-canvas').click({ position: { x: 700, y: 400 } });
    page.once('dialog', (d) => d.accept('No-go zone v2'));
    await page.getByTestId('marker-finish-button').click();

    // Exactly one *current* marker on screen, but two versions in the backend's full record.
    await expect(page.getByTestId('marker-list').locator('li')).toHaveCount(1);
    const history = await getHistory(incident.id);
    expect(history.markers).toHaveLength(2);
    expect(history.markers.filter((m) => m.replacedAt === null)).toHaveLength(1);
    const current = history.markers.find((m) => m.replacedAt === null)!;
    expect(current.version).toBe(2);
    expect(current.label).toBe('No-go zone v2');
  });
});

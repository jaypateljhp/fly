import type { Page } from '@playwright/test';

/** Drives the real join UI (name + optional role, click Join) — not an API shortcut. */
export async function joinViaUi(page: Page, incidentUrl: string, name: string, role = ''): Promise<void> {
  await page.goto(incidentUrl);
  await page.getByTestId('join-name-input').fill(name);
  if (role) await page.getByTestId('join-role-input').fill(role);
  await page.getByTestId('join-button').click();
  await page.getByTestId('participant-list').waitFor();
}

/** Drives the real creation UI. Returns the incident URL the app navigated to. */
export async function createViaUi(page: Page, title: string, name: string, role = ''): Promise<string> {
  await page.goto('/');
  await page.getByTestId('home-title-input').fill(title);
  await page.getByTestId('home-name-input').fill(name);
  if (role) await page.getByTestId('home-role-input').fill(role);
  await page.getByTestId('home-create-button').click();
  await page.waitForURL(/\/i\//);
  return page.url();
}

export async function placePointMarkerViaUi(page: Page, label: string, at: { x: number; y: number } = { x: 640, y: 360 }): Promise<void> {
  await page.getByTestId('marker-point-button').click();
  await page.getByTestId('map-canvas').click({ position: at });
  page.once('dialog', (d) => d.accept(label));
  await page.getByTestId('marker-finish-button').click();
}

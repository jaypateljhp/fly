import { expect, type Page } from '@playwright/test';
import { getHistory } from './api';
import { API_URL } from '../playwright.config';
import type { SimSnapshot } from '@cockpit/protocol';

/**
 * These helpers are the actual "oracle": they never hard-code an expected number.
 * Instead they read the backend's own truth and poll until the screen agrees with
 * it (or the poll times out and the mismatch becomes the failure). This is what
 * "judging meaning, not pixels" means in practice for this suite — see docs/design
 * for the full reasoning. No fixed sleeps anywhere in this file.
 */

export const screenParticipantCount = (page: Page) => page.getByTestId('participant-list').locator('li').count();
export const screenParticipantNames = (page: Page) => page.getByTestId('participant-list').locator('.participant-name').allTextContents();
export const screenFreshness = (page: Page, testid: string) => page.getByTestId(testid).getAttribute('data-freshness');

/** Fails (with a clear mismatch message) unless the UI's participant count converges with the backend's — this is exactly what a double-join bug breaks. */
export async function expectParticipantCountMatchesBackend(page: Page, incidentId: string): Promise<void> {
  await expect
    .poll(
      async () => {
        const [screenCount, history] = await Promise.all([screenParticipantCount(page), getHistory(incidentId)]);
        const backendCount = history.participants.filter((p) => p.status === 'joined').length;
        return screenCount === backendCount ? 'match' : `screen=${screenCount} backend=${backendCount}`;
      },
      { message: 'screen participant count must match the backend record of who has joined', timeout: 8_000 },
    )
    .toBe('match');
}

/** The event log is append-only audit evidence: every backend event must appear exactly once on screen. */
export async function expectEventLogMatchesBackend(page: Page, incidentId: string): Promise<void> {
  const history = await getHistory(incidentId);
  await expect(page.getByTestId('event-log').locator('li')).toHaveCount(history.events.length);
  const seqs = history.events.map((e) => e.seq);
  expect(new Set(seqs).size).toBe(seqs.length); // no duplicate seq in the backend's own record either
}

async function simState(): Promise<SimSnapshot> {
  const res = await fetch(`${API_URL}/api/control/state`);
  return res.json();
}

/** Compares the Telemetry panel's displayed battery % against the simulator's own ground truth for the selected drone. */
export async function expectTelemetryBatteryMatchesSim(page: Page, deviceId: string): Promise<void> {
  await expect
    .poll(
      async () => {
        const [screenText, state] = await Promise.all([page.getByTestId('telemetry-battery').textContent(), simState()]);
        const truth = state.drones[deviceId]?.battery;
        if (truth === undefined) return 'no-truth';
        const screenPct = Number.parseFloat(screenText ?? '');
        // Telemetry arrives on its own 1 Hz cadence; allow a couple of percent for the
        // in-flight gap between the sim tick and the panel's last received value.
        return Number.isFinite(screenPct) && Math.abs(screenPct - truth) <= 2 ? 'match' : `screen=${screenText} truth=${truth}`;
      },
      { message: "telemetry panel battery must match the simulator's own value for the selected drone", timeout: 8_000 },
    )
    .toBe('match');
}

/** A marker placed via one participant's screen must reach the backend's own record exactly once. */
export async function expectMarkerCountMatchesBackend(page: Page, incidentId: string, expectedCurrentCount: number): Promise<void> {
  const history = await getHistory(incidentId);
  const current = history.markers.filter((m) => m.replacedAt === null);
  expect(current).toHaveLength(expectedCurrentCount);
  await expect(page.getByTestId('marker-list').locator('li')).toHaveCount(expectedCurrentCount);
}

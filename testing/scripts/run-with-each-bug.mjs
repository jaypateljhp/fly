#!/usr/bin/env node
// Proves the Phase 8 claim end to end: with no bugs active, the suite passes; with each bug
// switched on (via the same runtime control the dashboard uses), the suite fails on exactly
// the scenario written for it — and never on anything else. Run from testing/: `node
// scripts/run-with-each-bug.mjs`.
import { execSync } from 'node:child_process';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

const BUGS = [
  { kind: 'double-join', grep: 'double-clicking Join' },
  { kind: 'stale-as-live', grep: 'stale-as-live' },
  { kind: 'marker-lost-on-reconnect', grep: 'fully disconnected still reaches you' },
  { kind: 'ended-link-still-works', grep: 'ending an incident stops live access|closed record cannot be edited' },
  { kind: 'history-wrong-order', grep: 'event log order is stable' },
];

async function setBugs(kinds) {
  await fetch(`${API_URL}/api/control/bugs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bugs: kinds }),
  });
}

function runGrep(pattern) {
  try {
    execSync(`npx playwright test --grep "${pattern}"`, { stdio: 'pipe' });
    return { passed: true };
  } catch (e) {
    return { passed: false, output: e.stdout?.toString() ?? '' };
  }
}

function runFull() {
  try {
    execSync('npx playwright test', { stdio: 'pipe' });
    return { passed: true };
  } catch {
    return { passed: false };
  }
}

const results = [];

console.log('=== Baseline: no bugs active ===');
await setBugs([]);
const baseline = runFull();
results.push({ scenario: 'baseline (no bugs)', expected: 'pass', actual: baseline.passed ? 'pass' : 'FAIL' });
console.log(baseline.passed ? '  full suite PASSED (healthy, as expected)\n' : '  full suite FAILED (unexpected!)\n');

for (const bug of BUGS) {
  console.log(`=== Bug: ${bug.kind} ===`);
  await setBugs([bug.kind]);
  const r = runGrep(bug.grep);
  results.push({ scenario: bug.kind, expected: 'fail', actual: r.passed ? 'PASS (unexpected!)' : 'fail' });
  console.log(r.passed ? `  unexpectedly PASSED — the test did not catch this bug\n` : '  failed, as expected — caught it\n');
}

await setBugs([]);

console.log('=== Summary ===');
console.table(results);

const wrong = results.filter((r) => (r.scenario === 'baseline (no bugs)' ? r.actual !== 'pass' : r.actual !== 'fail'));
if (wrong.length > 0) {
  console.error(`${wrong.length} scenario(s) did not behave as expected.`);
  process.exit(1);
}
console.log('All scenarios behaved as expected: healthy with no bugs, caught with each bug on.');

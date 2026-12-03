# Phase 10: facts and outline for your design doc + video

Everything below is raw material, organized to match exactly what the brief asks the design doc to cover, and what the video should demo. Write the actual 2-pager and record the video in your own words — this is reference, not a draft to copy. Pull the numbers and specifics from here; explain the reasoning yourself (you've been driving every decision, so this should mostly be recalling, not learning for the first time).

---

## 1. How you structured the build and directed your agents

- Worked phase by phase (0 → 10), each phase scoped to one FR cluster from the requirements doc, each ending in a commit and a plain-language entry in `docs/agent-log.md` explaining what was built, why, and how to verify it.
- Phase 0 (understand) and Phase 1 (design, document-only) came before any product code — the data model, freshness thresholds, join-link scheme and socket topic design were all decided and written down (`docs/design/product.md`) before Phase 2 touched a single file.
- Gave the agent explicit standing rules up front (`JAY_CONTEXT.md`): shared types only in `protocol/`, frontend never computes — only displays, typecheck before every commit, record ambiguous calls in `docs/design/simplifications.md` instead of guessing silently.
- Mid-build, hit a real environment wall (laptop had 0 bytes free on its main drive, no Docker) — redirected the agent to solve it rather than work around it quietly: moved the project to a drive with space, got Node-mode running, documented the Docker/video gap honestly instead of hiding it.
- When told the deadline was the same day, explicitly re-prioritized: cut from 6 suggested bugs to 5 achievable-and-provable ones, combined phases 2+3 into one pass, moved faster with less per-step check-in — all a deliberate judgement call, recorded as such.
- Caught and fixed two real product bugs *during* the build by actually running the app, not just reading code — see §2.

## 2. Product architecture and main simplifications

**Architecture**: built on the starter kit (simulator → backend → frontend over socket.io, shared types in `protocol/`), extended with one new backend module (`backend/src/incidents/store.ts`) and a parallel set of frontend pages/components — the existing Cockpit UI, map and telemetry panel are reused, not replaced.

- **Data model**: `Incident`, `Participant` (with two independent axes — `status` joined/left and `connection` connected/disconnected, because FR-1.4 needs both simultaneously), `MarkerVersion` (edits insert a new version, never mutate — old versions stay in the record), `Message` (one shape covers broadcast/DM/group via a `to` union, plus `urgent` and `isDroneRequest` flags), and `IncidentEvent` — the append-only log that is the actual source of truth; participant/marker/message lists are denormalized projections kept in lockstep with it on write.
- **Join link**: the incident's id *is* its join token (144-bit random, via `crypto.randomBytes`) — no separate secret, simplest thing that satisfies "hard to guess, one incident only."
- **Freshness**: one pure function (`computeFreshness` in `protocol/`), same thresholds used everywhere — Live/Delayed/Stale derived from each feed's own expected update rate (e.g. 2 Hz position: live ≤1.5s, stale beyond 4s; 1 Hz telemetry: live ≤3s, stale beyond 8s). Always keyed off local receipt time, never a payload's own timestamp (so `SIM_SPEED` can't lie about staleness). Video reuses the *same* function fed frame-advancement instead of message age.
- **Ending an incident** stops *live* access (new joins rejected, mutations rejected, sockets dropped) but the link keeps resolving to a read-only record — a reviewer who was never a participant lands straight on the closed record, no join form dead-end.

**Main simplifications** (all in `docs/design/simplifications.md`, 12 total) — headline ones:
1. Roles are free text, not an enum (outsiders from unknown orgs can't fit a fixed list).
2. One simulated drone fleet shared by every incident (matches the starter kit's single-site simulator).
3. "Request to the drone team" is a flagged message, not a separate entity.
4. Reconnect identity via a `sessionToken` in `sessionStorage`, not an account.
5. Map terrain defaults to flat, not Cesium World Terrain — removes a network-dependent WASM decode step, more honest for a product that has to work on poor networks (§8.3).
6. `frozen-video-live` bug not implemented — needs Docker, which this machine never had (see §6).

## 3. Testing system architecture and how it decides correct behaviour

- **Separate workspace** (`testing/`), Playwright *Test* (not raw Playwright) — real fixtures, an HTML reporter, parallelism control, for free.
- **The oracle pattern** (`testing/support/oracle.ts`) is the actual answer to "how do you decide what correct behaviour is": every check reads the backend's own current state fresh and polls until the screen agrees with it, instead of hard-coding an expected value. E.g. `expectParticipantCountMatchesBackend` doesn't assert "count is 2" — it asserts "the UI's count matches whatever the backend currently says is joined," which is what actually catches a double-join bug in either direction instead of just happening to match a guessed number.
- **UI driven for real** where it matters (`testing/support/ui.ts` — real clicks, real form fills), **API driven for setup/assertions** where the point isn't the UI mechanic (e.g. placing a marker from a second, resource-contended browser context — see the WebGL story in §6).
- Two real product bugs were found *by running this suite*, not by code review:
  1. The Cesium map viewer was being torn down and rebuilt on every incident update (a stale `useEffect` dependency — an inline function identity changing every render).
  2. A participant's own `participant.connected` event could never reach their own event log — a genuine race between socket connect and topic subscription, specific to the one non-retained topic (`events`). Fixed with a reconnect-triggered history re-sync.

## 4. Levels and categories covered

27 automated scenarios (25 run, 2 self-skip with a stated reason — see §6), spanning all three levels:

| Level | Categories covered | Examples |
|---|---|---|
| **L1** | Functional UI, end-to-end workflow, responsive UI | Full create→join→mark→message→end→review workflow; double-click join guard; actual bounding-box geometry proving mobile stacks and desktop sits side-by-side (not just "does it render") |
| **L2** | API and data, map/geospatial, telemetry, video | REST lifecycle + validation + access isolation between incidents; marker coordinates are real (not 0,0/NaN) and versioned; telemetry identity (right drone, not stale selection); freshness actually degrades under a real fault and recovers after |
| **L3** | Real-time/multi-user, network/recovery, security/permissions, audit/history, performance, usability | Marker from one participant reaches another live; forced disconnect recovers with no duplicate participant; marker placed *during* a full disconnect still arrives after reconnect; ended incident cuts live access immediately *and* for an already-open screen; closed record provably unrejectable to edit; event order + correct-actor attribution; time-to-interactive sanity check; key actions have real accessible names |

L2 and L3 are the majority of the suite by design — the brief calls these out as where the hardest problems (map, video, live data, multi-user) actually live.

## 5. The bugs you injected

Five, each a single guarded change, switched on via `BUGS` env var or `POST /api/control/bugs` (dashboard has toggle buttons, same pattern as the starter kit's own fault injection):

| Bug | Level | Mechanism |
|---|---|---|
| `double-join` | L1 | Join button's disable-guard skipped |
| `stale-as-live` | L2, telemetry | Freshness hook stops checking age, just says "live" forever once anything arrived |
| `marker-lost-on-reconnect` | L3, network | Skips the reconnect catch-up resync (undoes the real fix from §3) |
| `ended-link-still-works` | L3, security | Every end-of-incident gate bypassed; status still correctly shows "ended" |
| `history-wrong-order` | L3, audit | Marker/message events credited to the owner regardless of who actually acted |

**Proof, not a claim**: `testing/scripts/run-with-each-bug.mjs` sets each bug on via the runtime API, runs the specific test for it, resets, repeats. Verified result: baseline (no bugs) → full suite passes; every one of the five → fails on exactly its own test, nothing else. A 6th suggested bug (`frozen-video-live`) wasn't built — it needs the Docker video service this machine never had.

**A moment worth mentioning in the video**: the first version of `marker-lost-on-reconnect` didn't get caught by its own test. Rather than loosen the test, traced *why*: the marker list recovers via a retained socket topic regardless of the bug (retained topics replay on any resubscribe); the bug only breaks the non-retained event log. Fixed the test to check the event log instead — which is what the bug actually breaks.

## 6. How you keep cost and flakiness down

- `workers: 1`, deliberately not parallel — the control API's fault injection (`socket-refuse`, `sim-offline`, etc.) is *global*, affecting every incident's socket at once; parallel tests would let one spec's fault corrupt another's assertions.
- No fixed sleeps anywhere — every wait is either Playwright's own auto-waiting locators or `expect.poll` against a real condition.
- Video/trace evidence tuned to the actual cost: traced a real problem (tests timing out at 1.5–2.5 min) to Playwright's trace recorder continuously snapshotting two actively-rendering Cesium/WebGL canvases on this machine's software-rendered GPU — confirmed with a one-line experiment (`--trace=off` dropped one test from 2.5 min to 12s). Tracing is off project-wide now; screenshot+video-on-failure remain as lighter evidence. Whole suite dropped from ~10–11 min to ~2.5–3 min.
- Markers in multi-context tests are placed via the API, not a contended UI map-click, specifically where two live Cesium renderers are already open — the map-click interaction itself is proven separately in a single-context test.
- Video tests check their own precondition (`/api/health`) and self-skip with a stated reason rather than false-failing in an environment without Docker.

## 7. Tools and models used

- **Claude Code** (Sonnet 5) as the only agent, via the VS Code extension, directing one continuous session across all phases (no separate tools/agents for sub-tasks).
- **Playwright Test** for the testing system (not raw Playwright) — chosen for built-in fixtures, HTML reporting, and parallelism control.
- **Vitest** (already in the starter kit) for the existing unit tests — kept passing throughout, never bypassed.
- **TypeScript** everywhere, `tsc --noEmit` run before every commit.
- Stack is otherwise the starter kit's own: React 18 + Cesium + Zustand (frontend), Express + socket.io (backend), Node simulator.

## 8. What you would do next with two more weeks

1. **Verify the full Docker/video pipeline** in an actual environment with Docker (Codespaces) — this machine never had it; build and test the 6th bug (`frozen-video-live`) there.
2. **Group messaging UI** — the data model already supports an arbitrary `{kind:'group', participantIds:[...]}` target; only a multi-select compose UI is missing (today only "everyone", one DM, or the drone-team heuristic are exposed).
3. **Load/soak testing** — current performance coverage is one sanity check (time-to-interactive); a real multi-incident, many-participants, long-running load test would be the natural next addition.
4. **Full accessibility pass** — today it's "key actions have a real accessible name"; a proper WCAG audit (axe-core or similar) would go further.
5. **CI** — run the full suite and the bug matrix automatically on every push (GitHub Actions), not just on demand.
6. **Pagination/snapshotting for history** — `GET /history` replays the whole event log unpaginated; fine for a demo, would need bounding for an incident running for days.
7. **Real-device field testing** — geolocation is wired up but only manual click-to-place was exercised here (no real GPS/device available in this environment).

---

## Video outline (≤10 minutes, your own voice)

A suggested timed structure — adjust to how it feels natural to say out loud, but keep the bug demo near the start since the brief weights it specifically.

| Time | Content |
|---|---|
| 0:00–1:00 | **The demo first.** Open the dashboard, toggle one bug on (e.g. `double-join` — fast, visual, easy to narrate), show the Playwright report (or terminal) catching it with clear evidence, toggle it off, show the suite healthy again. |
| 1:00–3:00 | **Architecture.** Starter kit diagram (simulator → backend → frontend, shared `protocol/`) plus what you added (incident store, event log as source of truth, freshness module). Mention 2–3 main simplifications and *why* each one, not just what. |
| 3:00–5:30 | **How you directed the agent.** Phase-by-phase structure, the design-first discipline (Phase 1 before any code), the two real bugs the agent found and fixed by actually running the app (Cesium remount, event-log race) — this is your strongest "I understood what was built" evidence. |
| 5:30–8:00 | **Testing strategy.** The oracle pattern (judge against live backend truth, not hard-coded numbers) — explain with one concrete example. Levels/categories covered. The trace-recording debugging story in §6 (real engineering judgement under a real constraint, not papering over flakiness). |
| 8:00–9:30 | **The other four bugs**, quickly — what each one is and why it's realistic, and the "test didn't catch it the first time, here's why, here's the fix" story for `marker-lost-on-reconnect`. |
| 9:30–10:00 | **Next two weeks**, from §8 above — pick 2–3, not all 7. |

Keep the 2-page doc and the video complementary, not duplicates: the doc is for someone to *read and check facts against*; the video is where you *demonstrate you understand it*, in your own words.

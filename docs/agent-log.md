# Agent log

Plain-language log of each phase: what was built, why, what I was unsure about, and how Jay can check it himself.

## Phase 0: Understand and run

**What I did**

- Read `JAY_CONTEXT.md`, `AGENTS.md`, `docs/reference.md` and the product requirements (I found the requirements doc and the assignment PDF in the project folder — the PDF names the starter kit repo, which I then cloned).
- Got the starter kit running and checked it against the README's own "check it works" steps (minus video — see below).
- Found and fixed one real bug for our use case: `frontend/public/config.js` hardcoded `localhost` URLs, which would silently break the whole app once opened through a Codespaces forwarded URL (the browser would try to reach the API on the viewer's own machine instead of the Codespace).
- Wrote `docs/notes/starter-kit.md`: how data flows between the four services (simulator → backend → browser, video as a separate path), what each main file does, and exactly how fault injection works under the hood.

**Key decision and why**

This machine turned out to have 0 bytes free on its main drive and no Docker installed, so I moved the whole project to a drive with space (`J:\flytbase-incident-response`) and ran the starter kit's **Node mode** (`npm run dev`, no Docker) instead of the Docker mode the README leads with. Node mode runs backend+simulator+frontend directly and only needs Docker for the video service. This isn't a workaround for the actual product — the starter kit documents Node mode as a first-class option — but it does mean **video wasn't verified yet**, since that still needs Docker.

**What I'm unsure about / what still needs a real Codespace**

1. Whether the Codespaces port-forwarding fix in `config.js` actually works end to end — I could only reason about the Codespaces URL pattern from documentation; I have no way to open a real Codespace from here to confirm it.
2. Whether **video (WebRTC/WHEP) survives Codespaces port forwarding at all**. Port forwarding tunnels HTTPS/TCP; WebRTC media typically wants a UDP path after signalling. The signalling call might succeed while the stream itself doesn't connect. If so, we may need to treat video as a "control-API and label" level test rather than true pixel-level video in Codespaces, and note that as a simplification.
3. I have not yet run the full Docker stack (all four services) anywhere — only Node mode, locally.

**How you can verify this yourself**

1. Open this project (now at `J:\flytbase-incident-response`) in Codespaces (see the one small step I'm asking you for at the end of Phase 0).
2. Run `docker compose watch`, open the forwarded port for the Cockpit, and check the three things the README calls out: socket connected, four drones visible, video tile says "live".
3. Open the browser dev tools Network/WS tab and confirm the socket and API calls are going to the Codespaces forwarded hostname, not `localhost` — that confirms the `config.js` fix works.
4. Read `docs/notes/starter-kit.md` side by side with `backend/src/socket/server.ts` and `backend/src/control/faults.ts` — it should read as a plain-language version of exactly what those files do, nothing more.

## Phase 1: Product design

Proposed in `docs/design/product.md` (data model, socket topics, join-link scheme, freshness thresholds, layout) and `docs/design/simplifications.md` (the calls I made on ambiguous requirements). You reviewed it and said go. Nothing built yet in this phase — see Phase 2+3 below for the first real code.

## Phase 2+3: Incidents core + shared live picture

Built together (time pressure — deadline is today) rather than as two separate stop-and-review passes, per your go-ahead to move faster.

**What I built**

- `protocol/src/index.ts`: added `Incident`, `Participant`, `IncidentEvent` and related request/response types, plus `incidentTopic()` for the new socket topic names. Everything else only imports these, never redefines them (matches the starter kit's own convention).
- `backend/src/incidents/store.ts`: all incident state in memory. The event log (`appendEvent`) is the actual source of truth; the participant map is a denormalized copy kept in lockstep on every write, not re-derived on read (a speed choice, not a correctness one — see `docs/design/product.md` §1).
- `backend/src/incidents/router.ts`: `POST /api/incidents` (create), `/:id/join`, `/:id/leave`, `/:id/end`, `GET /:id/history` (catch-up + export), `POST /:id/participants/:pid/position`.
- `backend/src/socket/server.ts`: extended (not replaced) — a connecting socket can carry a `session-token` in its handshake, which identifies it as a specific participant (flips them to `connection: connected`); disconnect flips them back. The `events` topic is excluded from the retained-value replay, same reasoning the starter kit already uses for `alerts`.
- Frontend: `HomePage` (start an incident), `IncidentPage` (join form if you're new, or silently resume if your browser already holds a session for this link), `ParticipantList`, `EventLog`, and participant pins added to the existing `CesiumMap` (a separate entity set from devices, so the two don't interfere — see the `participant:` id prefix).
- Moved the original starter-kit demo to `/cockpit` (still works, untouched) and made `/` the new incident landing page.

**Key decisions and why**

1. **A participant's identity survives a page refresh via a `sessionToken` kept in `sessionStorage`**, sent back both over HTTP (to resume without creating a duplicate participant) and in the socket handshake (so the server knows which participant a given connection belongs to). This is the main structural reason the `double-join` bug (Phase 8) has to specifically defeat the UI, not just "refresh and rejoin" — the server already refuses to mint a second participant for a session it recognizes.
2. **Ending an incident cuts live access, but the link keeps resolving.** I verified this with curl: after `end`, a *new* join is rejected (409) but `GET /history` still returns the full record. That gap — live vs. readable — is deliberate and is exactly what the `ended-link-still-works` bug (Phase 8) will test.
3. **The event log orders entries by `seq`**, assigned by the backend on write, not by arrival time at any one client. This is what lets a reconnecting client safely ignore anything it's already seen (compare `seq`) instead of risking a duplicate.

**How I checked it (no visual UI testing skipped)**

- `npm run typecheck` and `npm test` pass across all four packages, nothing in the original Cockpit broke.
- Drove the new REST API directly with curl/Invoke-RestMethod: create → join → resume-with-same-session (confirmed same participant id, not a new one) → non-owner tries to end (403) → owner ends (200) → late join attempt (409) → history still readable after end (200). All matched the design doc.
- Ran the actual app in a real (headless) browser via a throwaway Playwright script (not the Phase 7 test suite — just a sanity check): one browser context starts an incident, a second, completely separate context joins via the link. Both sides show 2 participants live, the event log on the owner's side shows `started → joined → reconnected` in the right order with the right names, and a `leave` from the commander's side shows up live on the owner's side within ~1.5s. Screenshots confirmed the map, participant list, telemetry panel and the new green "me" pin all render with no console errors (the only console noise was Google map tiles occasionally 401ing on this machine's flaky connection and dock icon SVGs failing to load for the same reason — pre-existing behavior, not something this phase introduced).

**What I'm unsure about**

- Haven't yet tested what happens to a participant's `connection` state during a genuine network fault (socket-drop/socket-refuse from the control panel) rather than a clean browser-side disconnect — that's really a Phase 4 (freshness) and Phase 7 (testing) concern, not Phase 2/3, but worth you knowing it's not yet exercised under fault conditions.
- Real device geolocation (`navigator.geolocation.watchPosition`) is wired up but I only verified the manual click-to-place path, since this dev machine has no real GPS and Playwright doesn't grant location permission by default.

**How you can verify this yourself**

1. `npm run dev` from the repo root, open `http://localhost:5173/`, start an incident, then open the link it gives you in a second (private/incognito) browser window and join with a different name — you should see both of you in the participant list on both windows within a second or two.
2. Click "Set my location" and click anywhere on the map — a green dot with your name should appear there, and the other window should see it as a differently-colored dot.
3. As the owner, click "End incident" — your own screen should show "ended", and the other participant's screen should also flip to the ended banner without them refreshing.
4. Check the event log panel — every join/leave/connect/disconnect/start/end should be there, oldest at the bottom, each with a real name and time.

## Phase 4: Freshness everywhere

**What I built**

- `computeFreshness()` in `protocol/src/index.ts` — one pure function, the only place this logic exists. Backend doesn't currently call it (nothing server-side needs to *judge* freshness yet), but it's shared infrastructure both sides can use, matching the design doc's "one module" requirement.
- `frontend/src/hooks/useFreshness.ts` — re-evaluates every second (so a value that simply stops updating visibly ages even with no new event to trigger a re-render) and a `<FreshnessBadge>` component for a single consistent look everywhere.
- Wired into: `TelemetryPanel` (battery/position/attitude/dock each get their own badge — they can and do disagree, see below), `DeviceList` (per-drone badge from its heartbeat), `ParticipantList` (per-participant badge from their last reported position), and `VideoTile` (replaced the old ad hoc off/connecting/playing/reconnecting label with the same 5-state vocabulary as everything else).
- Added `receivedAt` tracking to the telemetry store: local wall-clock receipt time per device per attribute, separate from the payload's own `data`. This is the thing freshness is actually computed from.

**Key decision and why**

**Always use local receipt time, never a payload's own embedded timestamp**, for the "how old is this" calculation. The simulator can run at `SIM_SPEED ≠ 1`, so its own clock isn't real elapsed time — and more fundamentally, staleness is a question about how long *the viewer* has been looking at something unchanging, which only local receipt time answers correctly. This is written into the design doc (§5) and is why `useFreshness` stamps `Date.now()` itself rather than trusting anything from the server.

**Video reuses the exact same function**, fed frame-advancement instead of message age: the component samples the `<video>` element's `currentTime` once a second, and treats "did it move since last sample" as the receipt event. I deliberately did not touch the starter kit's own `whep.ts`, which already has a 4-second stall-detector that forces a WebRTC reconnect — that's a *resilience* mechanism (try again), freshness is a *display* mechanism (tell the truth about what's on screen right now); they now sit side by side instead of one replacing the other.

**How I checked it (live, not just typechecked)**

Ran the dev server, opened a real incident in a headless browser, and used the control API to inject `socket-drop` at 100% for 20 seconds on a selected drone, sampling the actual badges every few seconds:

```
t=0s (before any data arrived):      battery=unavailable   position=unavailable
briefly after real data flows:       battery=live          position=live
~5s into the drop:                   battery=delayed       position=stale
~8-11s into the drop:                battery=stale         position=stale
~2s after clearing the fault:        battery=live  (recovered on its own)
```

Position (2 Hz, tighter thresholds) visibly goes stale before battery (1 Hz) — that's the per-feed threshold table working as designed, not a coincidence, and both recovered the instant real data resumed, with no manual refresh.

**What I'm unsure about / not yet tested**

- Video freshness is implemented and reasoned through by code review, but **I haven't been able to watch it live** — this machine still has no Docker, so the video service (and therefore `video-freeze`) isn't running locally. This is the same parked item from Phase 0; it needs a real environment with Docker to actually see a frozen stream get correctly marked stale instead of live.
- I haven't yet tested freshness under a genuine `socket-refuse`/`sim-offline` fault (full disconnect rather than a drop) — expect `disconnected` to win immediately per the function's own ordering, but that specific path is Phase 7's job to pin down with a repeatable test, not just a one-off check.

**How you can verify this yourself**

1. Open an incident, select a drone, open the control panel (`localhost:4000/dashboard`) in another tab, and press one of the Faults buttons (e.g. "drop 30%" or "stale"). Watch the small freshness badges next to each telemetry row — they should start disagreeing with each other (position goes stale faster than battery) and all recover once you clear the fault.
2. The badges use `data-freshness="live|delayed|stale|disconnected|unavailable"` — you (or a test) can read that attribute directly instead of parsing text.

## Phase 5: Contributing and communicating

**What I built**

- Markers (`MarkerVersion` — point/line/area), versioned: editing never mutates, it inserts a new version with the same id and stamps `replacedAt` on the old one. Backend: `placeMarker`/`updateMarker` in the store, routes at `POST /:id/markers` and `POST /:id/markers/:markerId`. Frontend: a toolbar (point/line/area), click-to-place on the map (reusing the same click-handling pattern as "set my location"), and a `MarkersPanel` list with "Redraw" to create a new version.
- Messages (`Message`) — one shape for broadcast/DM/group via a `to` union, `urgent` for the short hard-to-miss style, `isDroneRequest` as a flag rather than a separate entity (routes to whichever participants have a role matching "drone/pilot/operator"), `acks` keyed by participant. Backend: `sendMessage`/`ackMessage`, routes at `POST /:id/messages` and `.../:messageId/ack`. Frontend: `MessagesPanel` with a compose form and a list showing ack counts and a "Mark received" button for broadcasts.
- Both markers and messages are retained full-list socket topics (`incident/{id}/markers`, `incident/{id}/messages`), same pattern as `participants` — this is a small deliberate extension beyond what `docs/design/product.md` originally sketched (which only described messages arriving via the event stream); a retained snapshot is simpler for the frontend and still consistent with how everything else in the app already works, so I made the call rather than leave it as a special case.

**A real bug I found and fixed while testing this live (not a guess — reproduced, diagnosed, fixed, reproduced-fixed)**

While testing markers+messages across two browser contexts, sending a message intermittently made a button become un-clickable ("element detached from the DOM, retrying") a few seconds later. I first suspected Cesium's World Terrain (WASM-based, network-dependent) — I switched the map to flat terrain to test that theory, reran, and the bug was identical, so that hypothesis was wrong and I discarded it (kept `flat` anyway, see below — it just wasn't *this* bug).

The actual cause: `IncidentPage` passed `onPlaceSelf={(lat, lon) => {...}}` to `CesiumMap` as a **new inline function on every render**. `CesiumMap`'s setup effect has `[onPlaceSelf]` as a dependency, and that effect's job is building the entire Cesium viewer — so on every single incident update (every message, every participant position tick, every event), it was **tearing down and recreating the whole 3D map**. That's not just a performance bug: it resets the camera and re-flies to home constantly, which would make the live map genuinely unusable in a real incident where messages and positions update continuously. Fixed by wrapping the handler in `useCallback` keyed only to `incidentId`/`me`, so it's stable across unrelated re-renders. Reran the exact same two-browser test afterward and it passed clean.

I'm noting this prominently because it's exactly the kind of bug the assignment is about: it would never show up in a type-check or a unit test, only in actually driving the running app the way a user would — which is the whole argument for Phase 7.

**Decision kept from the false lead:** switched `MAP_TERRAIN` from `world` to `flat` in `frontend/public/config.js`. It wasn't the cause of this bug, but it's still a reasonable call on its own merits: Cesium World Terrain needs a working connection to Cesium's ion service and does WASM-based decoding, which is one more thing that can fail on the poor/unstable networks this product explicitly has to work on (§8.3). Flat terrain has no such dependency. Recorded in `docs/design/simplifications.md`.

**How I checked it (live, two real browser contexts)**

Owner places a point marker ("No-go: tank 3") → a second participant joins via the link and sees it immediately. That participant sends an urgent broadcast → owner sees it in real time, acknowledges it, ack count updates. Same participant sends a message flagged "to drone team" → correctly routed to only the one participant whose role matched (the owner, role "Drone operator") rather than broadcasting to everyone.

**What I'm unsure about / simplifications**

- Line/area marker drawing works (multi-click, a live yellow preview on the map while drawing) but I only live-tested the point case end-to-end across two browsers; line/area are the same code path so I'm confident, but haven't specifically screenshotted them.
- The "drone team" targeting is a role-text heuristic (`/drone|pilot|operator/i`), not a real team concept — recorded in simplifications. Arbitrary group messaging (an ad-hoc set of specific people, not just this one heuristic) is supported by the data model (`{kind:'group', participantIds:[...]}`) but I didn't build a multi-select UI for it given time — only the drone-team heuristic and 1:1 DM are exposed in the compose form right now.

**How you can verify this yourself**

1. Open an incident, click "+ Point", click the map, type a label when prompted — it should appear immediately, including in a second browser window joined to the same link.
2. Click "Redraw" on an existing marker, place new points, finish — the marker list should still show one marker (same id), now at version 2.
3. Send a message as "urgent" to everyone from one browser; in another, acknowledge it; the sender's screen should show the ack count go up without a refresh.
4. Watch the map while someone else sends messages or moves — the camera should stay put (this is literally the bug I fixed; if it ever starts resetting/flickering again, that regression is back).

## Phase 6: History and review

**What I built**

- Closed a real gap in record integrity (§8.5 "the closed record cannot be edited"): `leave()` and `ackMessage()` in the backend store didn't check whether the incident had already ended. `placeMarker`/`updateMarker`/`sendMessage`/`updatePosition` already did; I found the two that didn't by re-reading every mutation against the checklist, not by a test catching it. Fixed both to no-op once ended.
- **A late-joiner catch-up was already working** since Phase 2 (joining fetches `GET /:id/history` and replays the full state), so Phase 6's real gap was specifically the *reviewer who was never a participant*: before this phase, visiting an ended incident's link with no stored session landed on a join form that would always fail (joining a closed incident is correctly rejected) — a dead end. Fixed in `IncidentPage`'s bootstrap: if the incident is already `ended` and there's no matching session, go straight to the read-only view instead of the join form. No new route needed — same link, same page, the content simply stops being live, exactly as designed in Phase 1.
- Enriched the event log with "what/where", not just "who/when": marker events now show the marker's label and coordinates, message events show a text snippet, by cross-referencing the event's `data` (which only ever carried an id) against the current markers/messages lists.
- Added an **Export** button (ended incidents only) — a plain link to the existing `GET /:id/export`, which the browser downloads directly since the backend sets `content-disposition: attachment`.

**How I checked it (live, a genuinely new browser identity)**

Created an incident, placed a marker, sent a message, ended it — then opened the same link in a **brand-new browser context with zero stored state** (not the owner, not reconnecting, no cookies/sessionStorage at all — simulating someone clicking the link for the first time after it's over). Confirmed: no join form appears; status shows `ended`; the participant list, marker, and message are all visible; the event log reads `"Jay placed a marker — "Staging point" at 18.5612, 73.6998"` and `"Jay sent a message — "Fire is under control""`; neither Leave nor End buttons render (this identity has no participant to leave/end as); the Export link is present and `GET`-ting it directly returns the full JSON record (events/markers/messages all present, status `ended`).

**What I'm unsure about**

- The exported JSON is exactly the internal `IncidentHistory` shape (incident + participants + markers + messages + events) — functionally complete for FR-5.2, but not specifically formatted as a "report for a human" (no narrative summary). Given time, correctness and completeness of the record won out over presentation of the export file itself.

**How you can verify this yourself**

1. Run through an incident, end it, then open the join link in a different browser (or an incognito window) that never joined — you should land directly on the read-only record, not a join form.
2. Check the event log — marker and message events should name what was placed/said, not just who did something generic.
3. Click Export on an ended incident and open the downloaded file — it should contain everything: participants, markers (all versions), messages, and the full event log in order.

## Phase 7: Testing system

**What I built**

A new workspace, `testing/` (Playwright Test, not raw Playwright — gives fixtures, parallelism control and an HTML reporter for free), separate from the product's own packages:

- `support/api.ts` — direct REST calls to the real running backend. This is "the backend's truth" side of every check.
- `support/oracle.ts` — the actual judging logic. Functions like `expectParticipantCountMatchesBackend` never hard-code an expected number; they poll until the screen agrees with a **fresh read of the backend's own state**, and fail with the mismatch if it never converges. This is what "judging meaning, not pixels" means concretely — e.g. the double-join test doesn't check "count equals 2", it checks "count equals whatever the backend currently says is joined", so it would catch a bug in either direction.
- `support/ui.ts` — drives the real UI (fills real inputs, clicks real buttons) for the interactions worth testing that way.
- 9 spec files covering all three levels: `l1-functional-ui`, `l1-responsive` (actual bounding-box geometry, not just "does it render"), `l2-api-and-data`, `l2-map-geospatial`, `l2-telemetry`, `l2-video` (see below), `l3-realtime-multiuser`, `l3-network-recovery` (drives the control API's fault injection), `l3-security-audit`, `l3-performance-usability` (deliberately scoped down — see "what I'm unsure about").

**Two real product bugs found and fixed by actually running this suite** (not by inspection):

1. **(Already in Phase 5's log, repeated here because testing is what surfaced it)** the Cesium viewer being torn down and rebuilt on every incident update.
2. **New, found while writing the multi-user test for joins/leaves**: a participant's own `participant.connected` event was silently missing from their own event log, every single time. Root cause: the `events` socket topic is deliberately not retained (so reconnecting clients don't replay old "new event" toasts — a sound design choice), but that means a client can only receive an event it was *already subscribed to* when the server published it. The server publishes a client's own connection event synchronously the instant it identifies the socket — before that same client's `Subscribe` message for `events` could possibly have reached the server (subscribing requires a round trip *after* the client's own `connect` fires). So the one event most tied to "did I just connect" was structurally guaranteed to be missed by the person it was about. Fixed by re-fetching `/history` and merging (dedup by `seq`, already built for this) every time the socket reaches `connected` — which also means any reconnect, not just the first connect, now self-heals any gap instead of trusting the live stream alone.

**A real engineering detour that's worth recording honestly**: several multi-browser-context tests were timing out at 1.5–2.5 minutes with no clear cause. I didn't just raise timeouts and move on — I traced it methodically: ruled out "3 contexts is just slow" (bounding-box math showed it wasn't proportional), ruled out "leftover zombie processes from a prior failed run" (killed everything, same result), and finally isolated it with a one-line experiment (`--trace=off`) that took one test from 2.5 minutes to 12 seconds. The actual cause: Playwright's trace recorder was continuously snapshotting two actively-rendering Cesium/WebGL canvases (this machine renders WebGL in software — "GPU stall due to ReadPixels" is in the raw Chromium logs) for the test's full duration, and finalizing that trace was itself slow enough to produce a corrupted zip on one earlier run. Tracing is now off project-wide; screenshot-on-failure and video-on-failure remain as evidence, which is lighter-weight and still real. The whole suite dropped from ~10–11 minutes to ~2.5 minutes once this was fixed.

**Design decisions and why**

- **`workers: 1`, not parallel.** The control API's fault-injection endpoints (`socket-kick`, `socket-refuse`, `sim-offline`, etc.) are global — they affect every incident's socket at once, not just the one under test. Running fully parallel would let one spec's fault corrupt another's assertions. Serial execution is slower but deterministic, which the assignment's own "keep cost and flakiness down" criterion is explicitly asking for.
- **Video tests skip themselves with a stated reason** (`test.skip` checking `/api/health`) rather than being deleted or left to fail — they're written correctly for an environment with Docker (a real Codespace), and the report will say exactly why they didn't run here, not pretend they passed or silently vanish.
- **Markers in multi-context tests are placed via the API, not a UI map click**, specifically where two live Cesium instances are already open — the map-click *interaction itself* is already proven working in single-context tests (`l2-map-geospatial.spec.ts`); forcing it through a second contended renderer would be testing this machine's GPU, not the product.

**What I'm unsure about / deliberately scoped down**

- Performance testing is one sanity check (time-to-interactive under 8s), not a load test. Given the time budget, I chose breadth across L1/L2/L3 categories over depth on any single one; load/soak testing would be a good first addition with more time.
- Accessibility is "do the key actions have a real accessible name" (`getByRole` with a name, which fails if they don't), not a WCAG audit. No axe-core or similar integrated.
- All of the above are honest trade-offs given a two-day deadline, not gaps I didn't notice — recorded here so you can represent them accurately rather than overclaim coverage.

**How you can verify this yourself**

1. `npm run test:e2e` from the repo root (needs the dev server running — `npm run dev` in another terminal, or Playwright will try to start it itself).
2. `npm run test:e2e:report` opens the HTML report — click into any test to see its steps, and screenshots/video for any that failed.
3. Read `testing/support/oracle.ts` — every function there reads the backend fresh each time; none of them trust a value captured earlier in the test.

## Phase 8: Bug injection

**What I built**

Five bugs (cut one — `frozen-video-live` — because it needs the Docker video service this machine never had; documented, not silently dropped), each a small change guarded by one flag:

| Bug | Level | What it actually does |
|---|---|---|
| `double-join` | L1 | Join button's disable-guard is skipped, so a fast double-click submits the join form twice — the exact example from the brief. |
| `stale-as-live` | L2, telemetry | `useFreshness` stops computing age entirely and just says "live" as long as anything has ever arrived — the telemetry equivalent of a stopped clock still showing a time. |
| `marker-lost-on-reconnect` | L3, network | Skips the reconnect catch-up resync I added in Phase 7 to close the `events`-topic race — reverting to the exact gap that fix closed. |
| `ended-link-still-works` | L3, security | Every end-of-incident gate (`join`, `leave`, `placeMarker`, `sendMessage`, `ackMessage`, `updatePosition`) is bypassed — the incident's `status` still correctly flips to `ended`, only the *enforcement* is gone, matching "shows live data" rather than "the link breaks." |
| `history-wrong-order` | L3, audit | `marker.created` and `message.sent` events are credited to the incident owner regardless of who actually did it. |

**How it's switched on**: `BUGS` env var (comma-separated), same convention as everything else in this starter kit — plus a runtime override at `POST/DELETE /api/control/bugs`, identical pattern to fault injection, with toggle buttons added to the existing control panel dashboard (`backend/public/dashboard.html`) so any bug can be switched on live for the video without restarting anything.

**The actual proof** (`testing/scripts/run-with-each-bug.mjs`): sets each bug on in turn via the runtime API, runs the specific test written for it, and resets. Result, verified by actually running it:

```
baseline (no bugs)        → full suite PASSES
double-join                → FAILS (double-click test)
stale-as-live               → FAILS (freshness-degradation test)
marker-lost-on-reconnect    → FAILS (disconnected-marker test)
ended-link-still-works      → FAILS (ended-access test)
history-wrong-order         → FAILS (event-order/actor test)
```

Every bug caught by a specific test, no false alarms at baseline.

**A mistake I caught myself, worth recording**: my first version of the `marker-lost-on-reconnect` bug didn't get caught — the test I'd written checked the *marker list*, which recovers on reconnect regardless of this bug, because `markers` is a retained socket topic that replays on any resubscribe. The bug only affects the non-retained `events` stream. I didn't just raise the bar until it passed — I figured out *why* it wasn't caught (retained vs. non-retained topics behave differently on reconnect) and fixed the test to check the event log instead, which is what the bug actually breaks. Re-ran the matrix after the fix to confirm.

**What I'm unsure about**

- `frozen-video-live` isn't implemented at all — it needs the video service, which needs Docker, which this machine never had working (see Phase 0). The other five don't depend on video.
- The bug list is cut from the original six suggested in `JAY_CONTEXT.md` to five achievable ones, not because five was a target — I chose ones I could actually implement *and* verify end-to-end in this environment, rather than claim coverage I couldn't prove.

**How you can verify this yourself**

1. `node testing/scripts/run-with-each-bug.mjs` from `testing/` — prints the exact table above, and exits non-zero if anything behaved unexpectedly.
2. Open `localhost:4000/dashboard`, expand "Bugs", click one on — then open the Cockpit and go find the broken behaviour yourself (e.g. click double-join's button fast, or send a message after ending an incident while the bug is on and check who gets credited).
3. `GET /api/control/bugs` any time to see exactly what's active.

## Phase 10: Design doc and video prep

Wrote `docs/design/phase10-facts.md` — organized exactly against the brief's own list (how you directed agents, architecture + simplifications, testing architecture, levels/categories, bugs, cost/flakiness, tools/models, next two weeks), plus a timed outline for the video. This is reference material for you to write the actual 2-pager and record the video yourself, in your own words — not a draft of either. Every fact in it is something built and verified earlier in this log, not a new claim.

**Where things stand**: Phases 0–8 are all complete, committed, and pushed — the product (incidents, shared live picture, freshness, markers/messages, history/review), the testing system (27 scenarios across L1/L2/L3, an HTML report, a genuine oracle pattern), and bug injection (5 bugs, each independently proven caught, with a runtime toggle and dashboard buttons) all work end to end as of this commit. Two real product bugs were found and fixed along the way by actually running the app (not just reading code) — the Cesium viewer remount bug and the event-log reconnect race — which is probably the single best evidence that this was genuinely tested, not just built.

**What's left is yours**: read `phase10-facts.md`, write the 2-page design doc, and record the video — both need to be in your own words since that's literally what's being graded. I can keep helping (answering questions about any decision, adjusting anything you want changed) but can't write either deliverable for you.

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

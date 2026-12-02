# Context for the coding agent: read this first, every session

## Who I am and what this is

I'm Jay Patel, a final-year BCA (Data Science) student from Pune. I applied for the
**Software Engineer Intern** role at **FlytBase** (drone operations software) and passed
the first round. This repo is my **hiring assignment**.

- **Deadline: Thursday 3 December 2026, 9:41 PM IST.** My personal target is to have
  the product done by Thursday 12:00, tests and bugs by 17:00, then the doc and the video.
- I'm running this in **GitHub Codespaces** (my laptop has only 4 GB RAM), so keep
  memory and build time in mind. Prefer headless browsers for tests.
- **FlytBase grades how I directed you, not your code.** They read a 2-page design doc
  and watch a 10-minute video in which I must explain the architecture and every important
  decision in my own words. So I must understand everything you build.

## Read these files before doing anything
1. `AGENTS.md` and `docs/reference.md`: the starter kit (Cockpit, backend, simulator, video, control API, faults).
2. `docs/requirements.md`: the full product requirements ("Live Incident Response"). The
   moments in §6, the functional requirements in §7 and the non-functional ones in §8 are
   what we build **and** what the tests check against.

## The assignment in short
1. **Build the product: Live Incident Response.** A shared live space where everyone
   working an emergency joins in seconds (link + name, no account, no install) and works
   from the same live map: drones, their telemetry and video, where every participant is,
   places marked, messages, and a full history. "Google Meet for incident response, where
   the call is a live map."
2. **Build a testing system** that tests the running product from the user's point of
   view (browser, several users at once, network faults) and returns reproducible evidence
   (screenshots, traces, logs). Unit tests or code analysis alone do not count.
3. **Inject realistic bugs** that can be switched on and off, and show that the testing
   system catches them **without being told which bug is on**. With no bug on, it must
   report the product healthy (no false alarms).
4. Testing levels to cover: L1 (visual, responsive, functional UI, end-to-end), L2 (API and
   data, map and geospatial, video, telemetry), L3 (real-time multi-user, state and
   persistence, network and recovery, performance, long-running, usability, accessibility,
   security and permissions, audit and history). L2 and L3 matter most.

## How I want you to work with me
- **Work in the phases below. Stop at the end of each phase**, show me what you did, and
  wait for my "go" before starting the next.
- **Before writing code in a phase, give me a short plan** (files you will touch, data
  shapes, decisions). I may change it.
- **Explain simply.** After each phase, add an entry to `docs/agent-log.md`:
  what was built, the key decisions and why, what you were unsure about, and how I can
  verify it myself. Write it so a BCA student can explain it in an interview.
- **Commit after each phase** with a clear message (`phase 2: incidents core`).
- Keep it simple. In-memory state on the backend is fine (no database, no auth), but the
  incident event log must be **append-only** and exportable as JSON.
- Follow the starter kit conventions in `AGENTS.md` (shared types in `protocol/`, the
  frontend only displays, commands go through the backend, deterministic simulator).
- Add `data-testid` attributes to everything the tests need to find.
- Don't break the existing Cockpit or its tests. Run `npm run typecheck` before committing
  where possible.
- If something in the requirements is ambiguous, pick a sensible simplification, tell
  me, and record it in `docs/design/simplifications.md` (it goes in my design doc).

## Phases

**Phase 0: Understand and run (no new features).**
Make sure the stack runs in Codespaces. Note: `frontend/public/config.js` uses
`localhost` URLs and the video uses WebRTC; check whether the Cockpit, socket and video
work through Codespaces port forwarding, and fix config if needed. Then write
`docs/notes/starter-kit.md`: how data flows (simulator → backend → browser), the main
files, and how faults are injected, in plain words.

**Phase 1: Product design (document only, no code).**
Propose in `docs/design/product.md`: the data model (Incident, Participant, Drone view,
Marker/Zone with versions, Message with recipients and acknowledgements, Event), the
socket events, the join link (hard-to-guess token, one incident only), how participant
locations are simulated (several browser sessions with mocked positions), the
**freshness model** (Live / Delayed / Stale / Disconnected / Unavailable with exact
thresholds, one shared module used everywhere), and the mobile vs desktop layout.
Wait for my approval.

**Phase 2: Incidents core (§7.1).**
Start an incident, share a join link, join with a name (no account), leave, end. Live
participant list with joined, left, connected and disconnected states. Ending cuts off
live access. Every action is recorded in the event log with a timestamp and the actor.

**Phase 3: Shared live picture (§7.2, §7.3).**
An incident page (mobile-first) with the map showing drones, participants and the
incident location. A drone detail panel showing state, position, telemetry, video and
warnings, rendering **whatever telemetry fields arrive** (FR-3.3, no fixed schema).

**Phase 4: Freshness everywhere (§8.1, §8.3).**
Every live item (drone telemetry, drone position, video, participant position, my own
connection) shows its freshness state. Detect a frozen video (frames not advancing) and
never label it live. Recover automatically after reconnect without duplicating anything.

**Phase 5: Contributing and communicating (§7.4, §6.2–6.5).**
Mark a point, a line or an area on the map (e.g. a no-go zone) and update it with a new
version, so the old one is clearly replaced. Messages to everyone, to one person, or to a
group, with "received" acknowledgements for broadcasts. A short "urgent" message style for
field users. A "request to the drone team" for a place on the map. Everything shared stays
linked to its place and time.

**Phase 6: History and review (§7.5, §8.5).**
A late joiner sees a catch-up timeline. After the incident ends, a read-only review page
shows the full ordered timeline (who, what, when, where) and can export it.

**Phase 7: Testing system.**
Playwright (headless), several browser contexts as different participants, scenarios
written from §6 and §8.1. Use the control API (`/api/control/*`) to drive drones and inject
faults (dropped telemetry, socket disconnect, frozen video). The test oracle compares
**what each user's screen shows** with **the backend's truth** (positions, freshness,
participant lists, event log), judging meaning, not pixels. Output an HTML report with
evidence (screenshots, traces, the steps to reproduce). Keep it fast and not flaky (no
fixed sleeps; wait for conditions).

**Phase 8: Bug injection.**
A `BUGS` setting (environment variable, read by backend and frontend) that switches on one
or more realistic bugs. Each bug is a small change guarded by its flag. Starting list (we
can change it):
1. `double-join`: the join button stays enabled, so a double click adds the same person twice (L1).
2. `stale-as-live`: telemetry keeps the "Live" badge after updates stop (L2, telemetry).
3. `frozen-video-live`: a frozen video is still labelled live (L2, video).
4. `marker-lost-on-reconnect`: a marker placed during a short disconnect never reaches the others, or arrives twice (L3, real-time and network).
5. `ended-link-still-works`: an ended incident's link still shows live data (L3, security).
6. `history-wrong-order`: the review timeline puts two events in the wrong order or credits the wrong person (L3, audit).
Show: no bugs → suite passes; each bug on → the suite fails on the right scenario with clear evidence.

**Phase 9 (only if time allows): agent-based exploratory testing.**
A Claude Code skill or instructions plus Playwright MCP that explores the app from a
user persona, run only on demand (to keep cost down), and reports findings with evidence.

**Phase 10: Help me prepare the design doc and video.**
Give me an outline and the facts (architecture, decisions, test coverage by level, bug
results, cost and flakiness measures, tools and models, next two weeks). I will write the
final doc and record the video in my own words.

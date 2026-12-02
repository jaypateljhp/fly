# Product design: Live Incident Response

Phase 1 proposal. Document only — nothing here is built yet. Section numbers (FR-x.x, §6/7/8) refer to `docs/requirements.md`.

## 0. Where this lives

No new service. We extend the two existing services the starter kit gives us:

- **`protocol/src/incident.ts`** (new file, re-exported from `protocol/src/index.ts`) — every type in this document, plus the freshness module (§5). This is the only place incident/participant/marker/message/event shapes are defined; backend and frontend both import from here, same convention as the existing device/telemetry types.
- **`backend/src/incidents/`** (new) — an `IncidentStore` holding everything in memory (JAY_CONTEXT: no database). One instance for the process, one entry per incident.
- **`frontend/src/`** — a few new routes (`/`, `/i/:token`, review view) alongside the existing Cockpit page, not a replacement for it.

The starter kit's socket hub, retained store and `Subscribe`/`Unsubscribe` mechanism (`backend/src/socket/server.ts`) are reused as-is for incident data — we add new topic names, not a second transport. The control API convention (plain HTTP under `/api/...`, frontend never computes, only displays) is reused the same way for incident actions.

## 1. Data model

### Incident

```ts
interface Incident {
  id: string;             // = the join token itself (see §3) — no separate internal id
  title: string;          // free text, set at creation ("Tank 3 fire")
  status: 'active' | 'ended';
  createdAt: number;
  endedAt: number | null;
  ownerParticipantId: string;
}
```

`id` doubling as the secret token is deliberate, not an oversight — see §3.

### Participant

```ts
interface Participant {
  id: string;
  incidentId: string;
  name: string;                // chosen at join, no account (FR-1.3)
  role: string;                // free text, e.g. "Fire — Incident Commander"; not an enum
  isOwner: boolean;
  status: 'joined' | 'left';          // explicit action
  connection: 'connected' | 'disconnected';  // live socket state
  joinedAt: number;
  leftAt: number | null;
  lastSeenAt: number;
  position: { latitude: number; longitude: number; updatedAt: number } | null;
}
```

`status` and `connection` are two independent axes on purpose. FR-1.4 asks for four distinct, simultaneously-meaningful states (joined / left / connected / disconnected) — e.g. someone can be `joined` + `disconnected` (network blip, still part of the incident) vs `left` + `disconnected` (they chose to leave). A single four-value enum would conflate "what they decided" with "what the network is doing right now," which is exactly the distinction §6.7 ("someone leaves" vs §6.6 "a participant goes silent") needs to keep visible.

`role` is free text, not an enum, because FR-1.3/G1 bring in people from organizations we can't enumerate in advance (gas company, hazmat, police — §6.7). Enforcing a fixed role taxonomy would contradict the whole premise.

### Drone view (not new storage — a derived read model)

The starter kit already owns drone/dock truth (`DeviceInfo` + telemetry topics). We don't duplicate it; we compose a view for the UI:

```ts
interface DroneView {
  device: DeviceInfo;                 // from the existing /api/devices
  telemetry: Record<string, {         // keyed by whatever attribute arrives — FR-3.3
    value: unknown;
    receivedAt: number;               // local wall-clock receipt time, see §5
    freshness: FreshnessState;
  }>;
  video: { enabled: boolean; url: string | null; freshness: FreshnessState };
}
```

`telemetry` is a `Record<string, ...>`, not fixed fields, specifically so FR-3.3 holds: if the simulator starts sending a new attribute tomorrow, this type doesn't change and the panel that renders it (Phase 3) just iterates the record.

### Marker / Zone (versioned)

```ts
type MarkerKind = 'point' | 'line' | 'area';

interface MarkerVersion {
  id: string;                 // stable across edits
  version: number;             // 1, 2, 3…
  incidentId: string;
  kind: MarkerKind;
  points: { latitude: number; longitude: number }[];  // 1 for point, 2+ for line/area
  label: string;
  style: 'info' | 'warning' | 'danger';
  createdBy: string;           // participant id
  createdAt: number;
  replacedAt: number | null;   // set the instant a newer version of the same id exists
}
```

An edit never mutates a version in place — it inserts a new `MarkerVersion` with the same `id`, `version + 1`, and stamps `replacedAt` on the old one. "Current" markers are simply `replacedAt === null`. This is what §6.2 ("the area changes... everyone needs to see the new boundary, and know the old one no longer applies") and the append-only record requirement (§8.5) both need: nothing is destroyed, the old boundary is still in the record for review, just no longer current.

### Message

```ts
type MessageTarget =
  | { kind: 'all' }
  | { kind: 'participant'; participantId: string }
  | { kind: 'group'; participantIds: string[] };

interface Message {
  id: string;
  incidentId: string;
  from: string;               // participant id
  to: MessageTarget;
  text: string;
  urgent: boolean;             // short, hard-to-miss style (§6.4 "hands full, eyes busy")
  isDroneRequest: boolean;     // flags "request to the drone team" (§6.5) without a separate entity
  refersTo?: { kind: 'marker'; id: string } | { kind: 'drone'; id: string } | { kind: 'position'; latitude: number; longitude: number };
  createdAt: number;
  acks: Record<string, number>;  // participantId -> ack timestamp
}
```

One shape covers one-to-everyone, one-to-one, and one-to-group (§6.4) via the `to` union. `acks` is only meaningfully *displayed* for `to.kind === 'all'` ("did it land?" — the commander needs to know a broadcast was received), but every message can technically collect acks — simpler than branching the type. "Request to the drone team" (§6.5) is a boolean flag rather than a separate entity: it's still a message tied to a place, just routed to drone-team participants and shown with a response affordance in the UI. `refersTo` is how FR-4.4 ("stays connected to the context it refers to") is satisfied for messages that aren't themselves a marker.

### Event (the append-only log — the actual source of truth)

```ts
interface IncidentEvent {
  seq: number;                 // monotonic per incident, assigned on write — defines order (§8.5)
  incidentId: string;
  at: number;
  actor: { participantId: string; name: string } | { kind: 'system' };
  type:
    | 'incident.started' | 'incident.ended'
    | 'participant.joined' | 'participant.left'
    | 'participant.connected' | 'participant.disconnected'
    | 'drone.command'
    | 'marker.created' | 'marker.updated'
    | 'message.sent' | 'message.acked';
  data: unknown;                // event-specific, e.g. { markerId, version }
}
```

**This is the central design decision of the whole data model**: the participant list, the current marker set and the message list are not independently "true" — they are denormalized read models kept in lockstep with this log every time something happens. The log itself is what's append-only, exportable, and never edited (FR-5.3, §8.5). In practice the backend updates the log and the in-memory maps in the same function call (not a literal fold-on-every-read, for speed), but conceptually the maps are always reconstructable from the log alone — which is what makes export (FR-5.2), late-join catch-up (FR-5.1) and "disputed order" review (§6.8) all the same mechanism rather than three separate features.

## 2. Socket events

One socket.io connection (the same one the Cockpit already opens), extended topic namespace, same `Subscribe`/`Unsubscribe` verbs:

| Topic | Payload | Retained? |
|---|---|---|
| `incident/{id}/status` | `{ status, createdAt, endedAt }` | yes |
| `incident/{id}/participants` | full current `Participant[]` | yes |
| `incident/{id}/markers` | full current (non-replaced) `MarkerVersion[]` | yes |
| `incident/{id}/events` | one `IncidentEvent` at a time, as it happens | **no** |

`events` (and by extension new messages, which arrive as `message.sent` events) is deliberately not retained — same reasoning the starter kit already applies to `alerts` ("retaining it replays old toasts on reconnect," `AGENTS.md`): a reconnecting client should not re-see "new message" toasts for messages it already has. Instead, a reconnecting or late-joining client calls `GET /api/incidents/:id/history` once (current status + participants + markers + the full event log so far) and then subscribes to `events` for anything after that. Every event carries `seq`, so a client that reconnects mid-stream can discard anything with `seq` ≤ the highest it already has — this is the mechanism that keeps a marker from arriving twice after a reconnect (directly relevant to the `marker-lost-on-reconnect` bug we'll inject in Phase 8).

Drone/dock telemetry topics are unchanged from the starter kit; an incident doesn't own a private fleet, it observes the same simulated site everyone does (see simplifications).

## 3. Join link and access

- The incident's `id` **is** its join token: `crypto.randomBytes(18)` → base64url, ~24 characters, 144 bits of entropy. No separate short id plus secret — one opaque value is simpler and already satisfies "hard to guess, one incident only" (FR-1.2, 8.4) without extra bookkeeping.
- URL: `https://<host>/i/{token}`. The frontend route calls `POST /api/incidents/{token}/join { name, role }`, which returns `{ participantId, sessionToken }`.
- `sessionToken` is stored in the browser's `sessionStorage` (not the URL, not a cookie) and sent back on reconnect/refresh so the same browser tab re-authenticates as the **same** participant instead of creating a new one. This is the main structural defence against accidental double-join-style bugs — the UI-level fix (disable the button) is still needed for the deliberate `double-join` bug in Phase 8, but the server already refuses to mint a second participant for a session it recognizes.
- There is no "list my incidents" endpoint and no index page listing active incidents — a client can only ever address the one incident whose token it holds (FR-1.6).
- **Ending an incident (FR-1.5, §8.4) stops *live* access, not the link itself.** On `POST /api/incidents/{id}/end`, status flips to `ended`, every socket currently subscribed to that incident's topics (participants/markers/events **and** that incident's device telemetry) is force-unsubscribed, and any further `Subscribe`/action call against an ended incident is rejected except read-only history (`GET /api/incidents/:id/history`, `/export`). The link keeps resolving — to a read-only review page (FR-5.2/5.3) — it just never pushes anything live again. This distinction is the exact line the `ended-link-still-works` bug (Phase 8) will cross: the bug is live data continuing to flow after end, not the link 404ing.

## 4. Participant location simulation

No real devices (per the assignment's own note). Each browser session gets a position through whichever of these is available, in order:
1. **Real browser geolocation**, if the user grants permission (`navigator.geolocation.watchPosition`) — works as-is on an actual phone.
2. **Manual placement**: tap/click a point on the map to say "this is me," which `POST`s to `/api/incidents/:id/participants/:pid/position`. This is also exactly how automated tests and multiple simulated participants (several browser contexts, per the assignment) drive position without any device — a Playwright context just calls the same endpoint with scripted coordinates.

Position updates are rate-limited client-side (roughly one every 3–5s) to match the "participant position" freshness thresholds below, rather than firing on every pixel of movement.

## 5. Freshness model

One pure module, `protocol/src/freshness.ts`, imported unchanged by backend and frontend — this *is* the "one shared module used everywhere" the brief asks for; nothing re-implements this logic a second time anywhere.

```ts
type FreshnessState = 'live' | 'delayed' | 'stale' | 'disconnected' | 'unavailable';

function computeFreshness(input: {
  myConnection: 'connected' | 'connecting' | 'reconnecting' | 'disconnected';
  everReceived: boolean;
  lastUpdateAt: number | null;   // local wall-clock ms of last receipt
  expectedIntervalMs: number;
  now: number;
}): FreshnessState
```

Logic, in order:
1. `!everReceived` → **Unavailable** (nothing has ever arrived — matches "the source never existed, was removed, or doesn't provide this information"; also naturally covers fields that don't apply to a device type at all, e.g. a dock has no `video`).
2. else `myConnection !== 'connected'` → **Disconnected** (if *my own* link is down, nothing behind it can honestly be called current, no matter how fresh the last value looked — "old or disconnected information must never look live").
3. else, `age = now - lastUpdateAt`:
   - `age ≤ expectedIntervalMs × 3` → **Live**
   - `age ≤ expectedIntervalMs × 8` → **Delayed**
   - else → **Stale**

One formula, per-feed behaviour comes only from `expectedIntervalMs`:

| Feed | Rate | expectedIntervalMs | Live ≤ | Delayed ≤ | Stale beyond |
|---|---|---|---|---|---|
| `heartbeat`, `battery`, `flight_status`, `dock` | 1 Hz | 1000 | 3 s | 8 s | 8 s |
| `global_position`, `attitude` | 2 Hz | 500 | 1.5 s | 4 s | 4 s |
| Participant position | mocked, ~every 3–5s | 5000 | 15 s | 40 s | 40 s |
| Video (see below) | sampled 1 Hz | 1000 | 3 s | 8 s | 8 s |

**`lastUpdateAt` is always local wall-clock receipt time** (`Date.now()` when the browser's socket handler fires), never a payload's self-reported timestamp. Two reasons: the simulator can run at `SIM_SPEED ≠ 1`, which decouples its internal clock from real elapsed time, and more fundamentally, "how stale does this feel" is a question about real seconds the viewer has been looking at an unchanging value — not something a remote clock should be trusted to answer (true for a simulator today, and would stay true against real drone hardware later).

**Video is not "retained-topic age," it's frame liveness** — exactly the case the brief calls out (§6.6 "the frozen picture," Phase 4 "detect a frozen video"). The player samples the `<video>` element's `currentTime` once a second; if it has advanced since the last sample, that counts as a receipt event and feeds into the *same* `computeFreshness` function above (`expectedIntervalMs = 1000`). A frozen stream that is still technically "connected" at the WebRTC layer will correctly fall through Live → Delayed → Stale as its `currentTime` stops moving, rather than staying labelled live just because the connection handshake never dropped. If the WHEP connection itself drops, that maps to `myConnection = 'disconnected'` for the video feed specifically. No stream configured for a drone at all → `everReceived = false` → Unavailable.

**My own connection** (the socket badge) isn't run through this function at all — it *is* one of the four `myConnection` values directly, since there's no "age" for a connection state, it's a state.

## 6. Mobile vs desktop layout

One codebase, one breakpoint (~768px), not two apps:

- **Mobile (field participant, §5 persona)**: full-screen map by default. Drone detail, messages and the people list open as full-screen sheets, not side panels — a phone can't fit map + panel at once, and pretending otherwise is exactly what §8.2 warns against ("genuinely usable on a phone, not just a desktop scaled down"). A floating action button opens the urgent-message composer in one tap (§6.4 "hands full, eyes busy"). Freshness badges are always visible on anything on screen, never hidden behind a tap.
- **Desktop (remote participant/commander persona)**: three-pane, extending the existing Cockpit layout (device list | map | telemetry panel) rather than replacing it — participant list and incident status on the left, map centered and largest, selected drone detail / messages on the right.
- **Review page** (post-incident, FR-5.2/5.3): same responsive shell, but contribute actions (place marker, send message) are removed rather than disabled, replaced by a scrubbable timeline control over the event log.

## 7. Open questions / simplifications

Recorded in full in `docs/design/simplifications.md`. Headline ones: a single incident fleet is shared by every incident (one simulated site, matching the starter kit's single global simulator); "request to the drone team" is a flagged message, not a separate entity; catch-up replays the whole event log with no pagination (acceptable for a 2-day assignment, called out as a scaling limitation).

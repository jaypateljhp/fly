# Starter kit: how it works (Phase 0 notes)

Plain-language notes on the FlytBase Cockpit starter kit, written while getting it running. For the control API, fault list and socket protocol in full detail, see `docs/reference.md` — this file is the "how it fits together" version.

## The five pieces

```
 Browser :4010 (or :5173 in Node mode)      Backend :4000                    Simulator (internal :4100)
┌──────────────────────┐ socket.io        ┌──────────────┐ socket.io /sim  ┌──────────────────┐
│ Cockpit (React+Cesium)│◄───────────────►│ Express +     │◄───────────────│ N docks + drones  │
│                        │                 │ socket.io     │  HTTP control  │ takeoff / land /  │
└──────────────────────┘                  │ + control API │────────────────►│ fixed heading     │
       │ WebRTC (WHEP)                     │ + dashboard   │                └──────────────────┘
       ▼                                   └──────┬────────┘
┌──────────────┐                                  │ MediaMTX API
│ Video :8889  │◄───────── one looping clip per drone (ffmpeg inside MediaMTX) ┘
└──────────────┘
```

- **Simulator** — owns the only "truth" about drones and docks: position, battery, flight state. It is a state machine (`simulator/src/drone.ts`, function `tick()`) that runs on a fixed clock (default 500 ms tick, seeded RNG so a run is reproducible). It never talks to the browser directly.
- **Backend** — a fan-out hub, not a database. It receives telemetry from the simulator over its own private socket.io namespace (`/sim`), remembers only the **last value per topic** ("retained store"), and re-publishes to every subscribed browser over the public namespace (`/`). It also exposes the HTTP control API (`/api/control/*`) that the dashboard and our own test scripts use to drive drones and inject faults.
- **Frontend (Cockpit)** — purely a renderer. It subscribes to topics over socket.io and a Zustand store (`telemetry.store.ts`) just holds `data[deviceId][attribute] = last payload`. It never computes drone state itself; whatever the backend republishes is what's shown.
- **Video (MediaMTX)** — serves one looping clip per drone over WebRTC (WHEP). The backend's control API starts/stops/mutates these streams; the frontend just requests a WHEP URL and plays it.
- **Protocol package** — the only thing all four share: topic names, payload shapes, command types, fault kinds. None of the services import each other directly — they only agree through `protocol/src/index.ts`. This is why the backend doesn't need to know what "battery" means to render anything, and why FR-3.3 (arbitrary telemetry fields) is realistic: the frontend store is keyed by whatever attribute name arrives, not a fixed schema.

## Data flow, end to end

1. Simulator ticks a drone's state machine → produces a payload for a topic like `flytbase/drone-1/telemetry/battery`.
2. Simulator pushes it to the backend over `/sim` via `PUBLISH`.
3. Backend stores it as the new "retained" value for that topic, then emits it to every socket that has joined that topic's room (`io.of('/').to(topic).emit(topic, payload)`).
4. Any browser that subscribed to that topic (via `Subscribe { topic }`) gets it as a plain socket.io event named exactly the topic string. A **newly** subscribing browser immediately gets whatever was last retained, so it doesn't start blank.
5. The frontend store writes the payload into `data[deviceId][attribute]` and components re-render off that.
6. Commands (takeoff/land) go the other way: frontend → backend's control API (or socket `Command` event) → backend forwards to the simulator → simulator's `command()` changes the state machine → next ticks produce new telemetry → flows back down the same path.

Video does not go through this socket/retained-store path at all — it's a separate WebRTC connection straight from the browser to MediaMTX (:8889), only orchestrated (started/stopped/degraded) through the backend's control API.

## How faults are injected

Everything starts from one HTTP call: `POST /api/control/fault { kind, deviceId?, seconds?, value? }`. The backend keeps the active faults in memory (`backend/src/control/faults.ts`) and checks them **at the moment data would flow**, not by physically unplugging anything:

- **`socket-kick` / `socket-refuse`** — forcibly disconnects all browser sockets, and (for `-refuse`) rejects new handshakes until a timer expires. This simulates a dropped connection; the frontend's existing reconnect logic (`socket-client.ts`) has to notice and recover.
- **`socket-delay` / `socket-drop`** — every call to `publish()` checks these before emitting: `drop` randomly skips the emit (except the `devices` topic, which is never dropped), `delay` holds it in a `setTimeout` with jitter. Nothing fakes the data — real telemetry is just withheld or slowed, which is exactly the kind of fault a test has to detect by watching for a value that stops advancing, not by looking for an error.
- **`sim-offline`** — same idea applied to the simulator's own private socket; backend reports `simulator: disconnected` from `/api/health`.
- **`video-freeze` / `-stutter` / `-degrade` / `-flicker`** — these call into MediaMTX through a `VideoController` to actually pause the stream, re-encode it at low fps/bitrate, or cycle it on and off. The video *label* in the frontend is driven separately from whether frames are actually advancing, which is exactly the "frozen video kept labelled live" trap the assignment calls out — the starter kit doesn't solve this for us, we have to.

Faults are purely in-memory and keyed by kind (+ deviceId for video ones), so clearing is just deleting map entries; nothing persists across a restart.

## Running it (what I verified)

The repo has two run modes:

- **Docker mode** (`docker compose watch`) — all four services containerized, Cockpit on **:4010**. This needs Docker, which was not available in this session (no Docker Desktop installed, and the primary drive had 0 bytes free, which would have blocked the image build regardless).
- **Node mode** (`npm install && npm run dev`, video still via `docker compose up -d video`) — backend, simulator and frontend run directly under Node 20+ with hot reload; Cockpit on **:5173**.

I ran **Node mode** (Node 22 on this machine) with the video container skipped (no Docker here):

```
curl localhost:4000/api/health   → {"status":"ok","simulator":"connected","video":"down","uptime":...}
curl localhost:4000/api/devices  → dock-1..4, drone-1..4 present
```

Backend, simulator and frontend all came up and talk to each other correctly; `video: down` is expected without Docker and is not a product bug. The full Docker stack (including video) still needs to be verified once in an actual environment with Docker — see below.

## The Codespaces-specific bug I found and fixed

`frontend/public/config.js` hardcoded:

```js
window.__config = { apiUrl: 'http://localhost:4000', whepUrl: 'http://localhost:8889', ... };
```

This is read once at page load and used for **both** the REST calls and the socket.io connection (`frontend/src/config.ts` → `socket-client.ts` just calls `io(config.apiUrl, ...)`). In GitHub Codespaces, each forwarded port gets its own public hostname (`https://<codespace-name>-<port>.app.github.dev`) — a browser loading the Cockpit from the forwarded `:4010`/`:5173` URL and then trying to reach literal `localhost:4000` would be asking the *viewer's own laptop*, not the Codespace, so the socket would never connect.

**Fix applied:** `config.js` now detects whether the page's own hostname matches the Codespaces forwarded-port pattern (`<name>-<port>.app.github.dev`), and if so rewrites the same pattern for port 4000 (API/socket) and 8889 (WHEP video) instead of using `localhost`. Outside Codespaces (plain `localhost`), it falls behind to the original literal URLs — no behavior change for local dev.

**Still to verify once in an actual Codespace** (can't be checked from this machine at all, regardless of disk space — "Codespaces port forwarding" only exists inside a real Codespace):
1. That the rewritten URLs actually reach the backend/video through the forwarded ports (ports likely need to be set to **public** visibility, since the private default requires a GitHub-authenticated request which plain `fetch`/socket.io calls from the page may not satisfy transparently).
2. **WebRTC media itself may not survive Codespaces port forwarding at all**, independent of the URL fix above: Codespaces port forwarding tunnels HTTPS/TCP traffic, but WebRTC media (after WHEP signalling) typically negotiates a UDP path. The signalling call (`whepUrl`) may succeed while the actual video stream still fails to connect. This needs a live check in Codespaces; if it fails, the fallback is to treat video as effectively untestable end-to-end in Codespaces and lean on the control API's video faults (which we can detect at the signalling/label level) rather than pixel-level video checks.

**Decision: parked, not blocking.** A Codespace was opened, but getting a remote terminal into it from this session hit repeated auth/network friction (git push over a flaky connection, GitHub token scopes, credential manager not able to prompt interactively) that wasn't worth more time against a two-day deadline. Backend/simulator/frontend are proven to work (Node mode, verified above); Docker/video is deferred to be checked directly by Jay, or revisited later in the build when there's a concrete reason to (e.g. right before recording the video, or once disk space is freed up for a local Docker install). The rest of the build proceeds on Node mode, which does not depend on this.

## Main files to know

| Concern | File |
|---|---|
| Shared types, topics, commands, faults | `protocol/src/index.ts` |
| Socket fan-out + retained values | `backend/src/socket/server.ts` |
| Control API routes | `backend/src/control/router.ts` |
| Fault logic | `backend/src/control/faults.ts` |
| Video orchestration | `backend/src/control/video.ts` |
| Drone/dock state machine | `simulator/src/drone.ts`, `simulator/src/world.ts` |
| Socket connection + reconnect | `frontend/src/socket/socket-client.ts` |
| All frontend state | `frontend/src/store/telemetry.store.ts` |
| Map rendering | `frontend/src/components/CesiumMap.tsx` |
| Runtime config (just fixed) | `frontend/public/config.js` |

## Environment note for future sessions

This machine's C: drive had **0 bytes free** and no Docker/Git installed, so the actual project now lives at `J:\flytbase-incident-response` (not the original `C:\Users\Jay Patel\Downloads\fly`). `npm`'s cache/temp also had to be redirected to `J:\npm-cache` / `J:\npm-tmp` (global npm config), since npm uses those regardless of project location. Docker and a live Codespaces check are still outstanding — see "Still to verify" above.

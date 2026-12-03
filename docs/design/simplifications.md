# Simplifications

Deliberate calls made where the requirements describe *what*, not *how*. Each one trades a realistic edge case for something buildable in the assignment's time window, without changing what a user can do. Referenced from `docs/design/product.md`; goes into the design doc.

1. **Incident id = join token.** One opaque random value is both the internal identifier and the secret that grants access, instead of a separate short id plus token. Simpler, and already satisfies "hard to guess, one incident only" (FR-1.2, §8.4). Trade-off: the id can never be shown in a UI without also exposing the capability to join — acceptable since nothing in the requirements needs a non-secret display id.

2. **Roles are free text, not an enum.** A fixed list of personas (fire/police/paramedic/...) would contradict FR-1.3/G1: outsiders from organizations we can't enumerate in advance need to get in. Trade-off: no role-based permissions (anyone can place a marker or message anyone) — acceptable because the requirements never ask for permission tiers between participants, only for isolation *between* incidents (§8.4).

3. **"Request to the drone team" is a flagged `Message`, not a separate entity.** It's still communication tied to a place (§6.5); it just carries `isDroneRequest: true` and routes to drone-team participants. Avoids a parallel request/response state machine for one specific case.

4. **One simulated fleet, shared by every incident.** The starter kit models a single site with one global simulator; incidents don't each get their own drones. Multiple incidents can exist, each with independent participants/markers/messages/events, but all observe the same simulated devices. Matches the non-goal "managing a permanent organization... fleet administration" — we're not building multi-tenancy the requirements never ask for.

5. **Late-join catch-up replays the full event log, unpaginated.** `GET /api/incidents/:id/history` returns everything from `seq` 1. Fine for an incident that runs for an hour or two in a demo/test; a real deployment running for days would need pagination or snapshotting. Called out here rather than silently degrading.

6. **Reconnect identity via a `sessionToken` in `sessionStorage`, not an account.** Lets a refreshed tab resume as the same participant (needed for FR-1.4's connected/disconnected states to mean anything, and for recovery without duplication, §8.3) without building any form of login. Trade-off: clearing storage or opening a new tab creates a new participant — acceptable, since the requirements explicitly rule out accounts (non-goals).

7. **Participant position comes from browser geolocation or manual map placement, never a real device.** Explicitly allowed by the assignment ("you do not need real people or real devices"). Manual placement doubles as the mechanism automated tests use to move simulated participants.

8. **The event log is the source of truth; participant/marker/message lists are denormalized projections kept in lockstep on write, not re-folded from the log on every read.** Same information either way — this is a performance choice, not a semantic one, and is what makes export, catch-up and audit review all one mechanism instead of three.

9. **Markers and messages are retained full-list socket topics**, same pattern as `participants`, rather than only arriving as events in the stream (which is what the original design doc sketched for messages). Simpler for the frontend to consume and consistent with everything else already working this way.

10. **"Request to the drone team" targets whoever's free-text role matches `/drone|pilot|operator/i`**, not a real team/organization concept (there isn't one — see #2). Falls back to broadcasting to everyone if no such participant exists, so a request is never silently swallowed.

11. **Map terrain defaults to flat, not Cesium World Terrain.** World terrain needs a working connection to Cesium's ion service and does WASM-based decoding — one more external dependency that can fail on the poor/unstable networks this product explicitly has to tolerate (§8.3). Flat terrain has none of that risk and is enough for this product's needs (nothing here depends on real elevation accuracy).

12. **`frozen-video-live` (the 6th suggested bug) wasn't implemented.** It needs the Docker-based video service, which this machine never had working (see Phase 0 / `docs/notes/starter-kit.md`). The other five bugs (`double-join`, `stale-as-live`, `marker-lost-on-reconnect`, `ended-link-still-works`, `history-wrong-order`) don't depend on video and are each verified end-to-end — see `testing/scripts/run-with-each-bug.mjs`.

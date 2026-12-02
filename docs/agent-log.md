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

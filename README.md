# DevConnect

Real-time collaborative code editor with skill-based matchmaking — get paired with another developer instantly and code together live, like Google Docs for code.

**[Live demo →](#)** *(add link once deployed)*
![demo](./demo.gif) *(add a short screen recording of two windows syncing live)*

---

## What it does

1. Sign up / log in
2. Pick a language + skill level, join the matchmaking queue
3. Get paired with another online user within ~3 seconds
4. Code together in a shared, real-time synced editor — plus a live chat panel
5. Session ends → a snapshot of the code is saved to your history

---

## Technical highlights

This isn't a CRUD app — the core problem is **real-time state synchronization under concurrency**, the same class of problem behind tools like Google Docs and Figma.

- **CRDT-based collaborative editing** (Yjs + Monaco) — multiple users can type in the same file simultaneously with automatic, conflict-free convergence. No locking, no "last write wins" data loss.
- **Custom Yjs sync relay** — the official `y-websocket` server package requires a pre-release Yjs version incompatible with the rest of the stack. Diagnosed the conflict and hand-built a compatible WebSocket relay (`y-protocols` + `lib0`) instead of downgrading the whole stack.
- **Redis-backed matchmaking queue**, sharded by `language:skillLevel`, matched via a lightweight polling model — average match time under 3 seconds.
- **JWT enforced at every layer** — REST routes, Socket.io handshakes, and the Yjs relay's WebSocket upgrade all reject unauthenticated or unauthorized requests before a connection is ever established. Session access is scoped to the two matched participants only (verified via 401/403, with 404s on non-participant lookups to avoid leaking session existence).
- **Snapshot-on-last-disconnect persistence** — session state is saved to MongoDB only when the final participant leaves, avoiding orphaned/unpersistable documents from a still-active partner.

## Known limitations (and how I'd fix them)

Documenting these honestly rather than hiding them:

- **Matchmaking poller assumes a single server instance.** Running multiple instances behind a load balancer would let two pollers race on the same Redis queue, potentially pairing users incorrectly. Fix: wrap the pop-and-pair step in a Redis Lua script for atomicity.
- **Session-participant registry is in-memory**, not persisted. A server restart mid-session orphans active sessions. Fix: move to Redis with a TTL.
- **No reconnect handling** — a dropped connection currently ends the session rather than allowing rejoin within a grace period.

## Stack

**Frontend:** React (Vite), Monaco Editor, y-monaco
**Backend:** Node.js, Express, Socket.io, Yjs
**Data:** MongoDB (persistence), Redis (matchmaking queue, presence)
**Auth:** JWT, bcrypt

## Architecture

```
Client (React) ──WebSocket──> Socket.io (matchmaking, chat, presence)
     │                              │
     │                              └──> Redis (queue, matching)
     │
     └── Yjs doc synced via custom relay ──> MongoDB (session snapshots on end)
```

## Running locally

```bash
# Prereqs: Node 18+, MongoDB, Redis running locally

# Server
cd server
npm install
npm run dev

# Client (separate terminal)
cd client
npm install
npm run dev
```

Requires a `.env` in `server/` with `MONGO_URI`, `JWT_SECRET`, and `REDIS_URL` — see `.env.example`.

## Build process

Built in incrementally verified phases — each tested end-to-end against a live MongoDB/Redis backend before the next began: auth → matchmaking → real-time sync → persistence → chat. Full design-decision log in [`NOTES.md`](./NOTES.md).

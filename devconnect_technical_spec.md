# DevConnect — Technical Spec v1

**What it is:** Real-time collaborative code editor with skill-based matchmaking for pair programming / interview practice.

**Build order:** Phases below are sequential. Do NOT let Claude Code jump ahead — each phase should work end-to-end before starting the next. This matters for two reasons: (1) you can actually test and understand each layer before the next one sits on top of it, (2) if something breaks, you know which phase broke it.

---

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite | fast dev loop |
| Editor | Monaco Editor + Yjs (`y-monaco`, `y-websocket`) | Yjs = CRDT, handles concurrent edits without conflicts |
| Backend | Node.js + Express | matches your existing stack knowledge |
| Real-time | Socket.io | WebSocket + fallback, room support built in |
| Queue/Presence | Redis | pub/sub for horizontal scaling, fast ephemeral state |
| Persistence | MongoDB | session history, user profiles |
| Auth | JWT (simple email/password to start — skip OAuth, it's a distraction) |

---

## 2. Architecture (text form — ask me to render this as a diagram if you want it visual)

```
Client (React) ──WebSocket──> Socket.io server ──> Redis (pub/sub, presence, queue)
     │                              │
     │                              └──> MongoDB (sessions, users, history)
     │
     └── Yjs doc synced via y-websocket provider ──> Yjs WS server (can be same Socket.io process to start)
```

Two logical real-time channels:
- **Signaling channel** (Socket.io): matchmaking, presence, session lifecycle events
- **Document channel** (Yjs): the actual code-editing sync — keep this separate conceptually even if same server process, because it lets you explain *why* you'd split them at scale (different load profiles: signaling is bursty/small messages, doc sync is continuous/larger payloads)

---

## 3. Data Models (MongoDB)

```js
// User
{
  _id, email, passwordHash, username,
  skillLevel: "beginner" | "intermediate" | "advanced",
  languages: ["javascript", "python", ...],
  createdAt
}

// Session
{
  _id, participants: [userId, userId],
  problemId,           // ref to Problem
  language,
  startedAt, endedAt,
  finalCode: String,   // snapshot at end, not full history (see Redis note below)
  status: "active" | "completed" | "abandoned"
}

// Problem
{
  _id, title, difficulty, tags: [String],
  description, starterCode: { [language]: String }
}
```

**Design decision to be ready to explain:** why session history stores only a final snapshot, not every keystroke — keystroke-level Yjs updates are ephemeral (kept in Redis/memory during the session for sync), only the end state is durably persisted. Storing every CRDT update forever is unnecessary write load for a feature nobody needs (replay).

---

## 4. Redis Key Design

```
queue:{language}:{skillLevel}      -> LIST of userIds waiting (matchmaking queue, sharded by lang+level)
presence:{userId}                  -> STRING "online" | "in_session", TTL 30s (heartbeat-refreshed)
session:{sessionId}:doc            -> Yjs document state (or handled in-memory if single server)
session:{sessionId}:participants   -> SET of userIds
```

**Matching algorithm (keep it simple for MVP):** poll-based — every 3s, check each `queue:{lang}:{level}` list; if length >= 2, pop two, create session. This is intentionally simple (not a priority-matching algorithm) — be ready to explain the naive version AND what you'd improve (e.g. widening skill-level tolerance the longer someone waits, to avoid infinite queue starvation).

---

## 5. WebSocket Event Contracts (Socket.io)

**Client → Server:**
```
"queue:join"      { language, skillLevel }
"queue:leave"     {}
"session:leave"   { sessionId }
"code:cursor"     { sessionId, position }   // cursor presence, not the code itself (Yjs handles that)
```

**Server → Client:**
```
"queue:matched"   { sessionId, partnerUsername, problem }
"session:partner_left"  { sessionId }
"session:ended"   { sessionId }
```

Yjs sync events are handled by the `y-websocket` provider under the hood — you don't hand-roll those, but you DO need to be able to explain what's happening: each client holds a local Yjs doc, edits generate small binary update messages broadcast to all peers in the room, and CRDT merge logic guarantees all clients converge to the same state regardless of message order or timing.

---

## 6. REST API Routes

```
POST   /api/auth/signup
POST   /api/auth/login
GET    /api/problems              (list, filterable by difficulty/tags)
GET    /api/problems/:id
GET    /api/sessions/history      (auth'd user's past sessions)
GET    /api/sessions/:id
```

Keep matchmaking OUT of REST — it's inherently stateful/real-time, belongs in the WebSocket layer, not polled HTTP. Be ready to explain why (polling for match status wastes requests and adds latency vs. a persistent connection).

---

## 7. Folder Structure

```
devconnect/
├── client/               (React + Vite)
│   ├── src/
│   │   ├── components/   (Editor.jsx, Queue.jsx, SessionRoom.jsx)
│   │   ├── hooks/        (useSocket.js, useYjsDoc.js)
│   │   └── pages/
├── server/
│   ├── src/
│   │   ├── routes/       (auth.js, problems.js, sessions.js)
│   │   ├── sockets/      (queueHandler.js, sessionHandler.js)
│   │   ├── services/     (matchmaking.js, redisClient.js)
│   │   ├── models/       (User.js, Session.js, Problem.js)
│   │   └── index.js
├── README.md
```

---

## 8. Build Phases (feed these to Claude Code one at a time)

**Phase 1 — Skeleton:** Express server + MongoDB connection + basic auth (signup/login/JWT). React app with login screen. No real-time yet.

**Phase 2 — Matchmaking:** Redis queue, join/leave, naive polling matcher, `queue:matched` event wired to client. Test with two browser tabs.

**Phase 3 — Real-time editor:** Yjs + Monaco + y-websocket integration inside a session room. Two tabs editing the same doc live.

**Phase 4 — Persistence + history:** save session snapshot on end, session history page.

**Phase 5 — Polish:** presence indicators, reconnect handling, problem selection UI.

Stop after Phase 3 if you're time-constrained — Phases 1–3 alone already give you the hard, defensible technical content (matchmaking + CRDT sync). Phases 4–5 are resume-completeness, not technical depth.

---

## 9. What you need to be able to explain in an interview

- Why CRDT (Yjs) over Operational Transform for collaborative editing
- How Redis pub/sub enables horizontal scaling of the WebSocket layer (multiple server instances need a shared broadcast mechanism — a single in-memory Socket.io server can't fan out across processes/machines)
- Why matchmaking queue is sharded by `language:skillLevel`, and the starvation tradeoff
- What happens on client disconnect mid-session (heartbeat TTL expiry, partner notification)
- Why doc-level real-time state is ephemeral/in-memory-first and only snapshotted to Mongo, not the reverse

If you can't answer these cold after building it, that's the signal to slow down and actually read the code Claude Code writes — not just accept it.

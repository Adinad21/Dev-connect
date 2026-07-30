# Build Notes

Log of non-trivial decisions made while building each phase. Ordered roughly as built.

## Phase 1 — Express + MongoDB + JWT auth, React login screen

### Server

**ES modules over CommonJS.** Set `"type": "module"` in `server/package.json` and used `import`/`export` throughout. All the dependencies (express, mongoose, jsonwebtoken, bcryptjs) support ESM fine, and it keeps the codebase consistent with the client (Vite defaults to ESM). Alternative considered: CommonJS, which is still more common in Express tutorials/boilerplate, but there's no real benefit to it here.

**bcryptjs instead of bcrypt.** `bcrypt` is a native C++ addon that needs to be compiled on install, which is a common source of friction (missing build toolchain, platform mismatches) especially in sandboxed/CI environments. `bcryptjs` is a pure-JS reimplementation — slightly slower, but for auth-request volume at this stage that's irrelevant, and it removes a whole class of install failures.

**JWT holds only the user ID (`sub`), not the full user object.** Keeps the token small and means permission/profile changes don't require reissuing tokens — routes that need user data look it up by ID. Standard practice, but worth stating since the spec's `User` model has several fields that could have been tempting to stuff into the payload.

**Server exits if MongoDB fails to connect on startup.** `index.js` awaits `connectDB()` before calling `app.listen()`, and the top-level `start()` catch does `process.exit(1)` on failure. Rationale: this app has no code paths that work without a DB (every route eventually touches Mongo), so a partially-started server that accepts connections but 500s on everything is worse than a fast, loud failure. Alternative considered: start the HTTP server regardless and let individual routes fail — rejected because it hides the real problem behind misleading 500s instead of a clear startup error.

**No auth middleware / protected routes yet.** The spec's Phase 1 scope is signup/login only — there's no authenticated route to protect yet (that shows up in Phase 2+ when sessions/problems need a logged-in user). Didn't build `middleware/auth.js` speculatively since nothing calls it yet; the folder structure in Section 7 doesn't list one either.

**Signup/login error messages are deliberately generic.** Login returns the same "invalid email or password" whether the email doesn't exist or the password is wrong, to avoid leaking which emails are registered (a common auth footgun). Signup does distinguish duplicate email (409) from validation errors (400) since knowing "this email is taken" is normal signup UX, not a leak in the same sense.

**Added `services/db.js` even though Section 7's example listed `matchmaking.js` and `redisClient.js` under `services/` (both later-phase concerns).** The folder is clearly meant for this kind of infrastructure glue, so a Mongo connection helper fits the intent even though it wasn't named explicitly.

### Client

**No router library.** The spec's `pages/` folder and Phase 1 scope ("React app with login screen") don't call for multi-route navigation yet — there's exactly one screen state that matters right now (logged out vs. logged in), plus a login/signup toggle. Used local component state (`authMode`) instead of pulling in `react-router` for a single-toggle case. Will reconsider once Phase 2+ adds actual pages (queue, session room) that need real URLs.

**Added `hooks/useAuth.js`, not named in the spec's hooks list.** Section 7 shows `useSocket.js` and `useYjsDoc.js` as examples for later phases, not an exhaustive list. Phase 1 needs *some* place to hold auth state (token/user) and persist it to `localStorage`, and a hook is the natural fit given the folder structure already anticipates hooks for cross-cutting concerns.

**Token + user persisted to `localStorage`, not cookies.** Simplest option for a same-origin-during-dev, no-SSR SPA; avoids CSRF-token plumbing that cookie-based auth would need. Trade-off: vulnerable to XSS-based token theft if the app ever renders untrusted HTML — acceptable for now since there's no such surface yet (no markdown/HTML rendering), but worth revisiting if that changes.

**`api.js` is a thin fetch wrapper, not axios.** Two endpoints, both POST, both JSON — didn't justify a dependency for what's a ~15 line wrapper. Revisit if Phase 2+ needs interceptors (e.g. auto-attaching the JWT to every request) or retry logic.

**Deleted the Vite starter boilerplate** (`assets/`, counter button, docs/social links in `App.jsx`) rather than leaving it alongside the real app. It wasn't going to be reused and dead sample code is worse than no code.

### Verified before calling Phase 1 done

- `npm install` clean in both `server/` and `client/`.
- `npm run build` in `client/` succeeds (production bundle, no import errors — confirms the boilerplate asset removal didn't leave dangling imports).
- Started the server against a real local MongoDB instance (already running on this machine) and hit every auth path with `curl`: health check, signup, duplicate-email signup (409), login with correct password, login with wrong password (401), signup with missing fields (400). All behaved as expected.
- Confirmed the Vite dev server serves `index.html` and `src/main.jsx` correctly (200s, no missing-asset errors).
- **Could not do a real browser render check.** Playwright's Chromium is installed in this environment but its headless-shell binary fails to launch (`libnspr4.so` missing) and there's no `sudo` available to install it. So the login/signup UI has been verified by code review and by confirming the build/dev-server pipeline works end-to-end, but not by literally clicking through it in a browser. If you want that last mile of confidence, run `client` and `server` locally (`npm run dev` in each) and click through signup → logout → login yourself.

## Phase 2 — Redis matchmaking queue, naive poller, `queue:matched` over Socket.io

### Server

**Socket.io connections require a JWT up front, not just queue actions.** The auth middleware (`io.use` in `index.js`) rejects the handshake entirely if `socket.handshake.auth.token` is missing or fails `jwt.verify` — there's no way to open a socket and then get rejected later on `queue:join`. This matches "matchmaking should require a valid JWT" literally: an unauthenticated socket can't do anything, including staying connected. Token is read from the `auth` payload (not a query string) so it doesn't end up in server access logs.

**JWT auth middleware lives in `index.js`, not in `sockets/`.** Section 7's `sockets/` folder is for per-feature event handlers (`queueHandler.js`, `sessionHandler.js`); connection-level auth is infrastructure that every socket needs regardless of feature, so it's registered once on `io` alongside where `io` itself is constructed. Kept `queueHandler.js` focused purely on queue events, assuming `socket.data.userId` already exists by the time it runs.

**Added `queue:joined`, `queue:left`, and `queue:error` events beyond the spec's literal client↔server contract (Section 5 only lists `queue:join`/`queue:leave` in and `queue:matched` out).** Without an ack, the client has no way to distinguish "waiting for a match" from "the join silently failed validation" — e.g. bad `skillLevel`. These are cheap, additive, and don't change the shape of `queue:matched`, so they're a UX necessity rather than scope creep. Documenting in case you want to trim them once the client has a different way to infer state.

**Language is lowercased/trimmed before building the Redis key.** `queue:{language}:{skillLevel}` would otherwise silently fragment into `queue:JavaScript:...` vs `queue:javascript:...` for two users who both meant the same language, and they'd never match. Server normalizes rather than trusting the client to send a canonical form.

**Queue discovery uses Redis `SCAN` with `MATCH queue:*:*` on each 3s poll tick, not a maintained "active keys" set.** The spec's Section 4 key design doesn't list a registry of active queues, and maintaining one correctly (add on first push, remove on last pop, handle races) is more moving parts than a naive MVP needs. `SCAN` is cursor-based and non-blocking (unlike `KEYS`), so it's safe to run against a real Redis instance every 3 seconds even though it's still a full scan under the hood — acceptable at this scale, worth revisiting (e.g. a `queue:active` set) if the number of distinct language×skillLevel combinations grows large.

**`sessionId` is `crypto.randomUUID()`, generated in-memory — no `Session` document is created in MongoDB.** The user's Phase 2 instructions explicitly excluded session persistence ("Don't build the editor or session persistence yet"), and the technical spec assigns snapshot persistence to Phase 4. A session needs *an identifier* now so `queue:matched` has something to hand the client, but nothing about it is durable yet — if the server restarts, in-flight matches are simply gone, which is fine since Phase 3's editor room doesn't exist yet either to consume that id.

**`queue:matched`'s `problem` field is always `null`.** The Problem model and `/api/problems` routes (spec Section 6) haven't been built in any phase so far — there's nothing to populate this field with yet. Kept the field in the payload (matching the spec's contract shape exactly) rather than dropping it, so the client-side shape doesn't need to change again when Problem support lands.

**Skipped the `presence:{userId}` Redis key from Section 4** (online/in_session with a 30s heartbeat TTL). That's general presence tracking, not something `queue:join`/`queue:leave`/matching need to function, and Section 8 files "presence indicators" under Phase 5 (Polish). Adding it now would be building ahead of what was asked.

**Matching pops are sequential (`LPOP` twice), not a single atomic multi-key operation.** There's exactly one poller running in one process on a `setInterval`, so there's no concurrent poller that could race on the same list — a Lua script or `MULTI` transaction would be solving a problem that doesn't exist yet. Would need revisiting only if the matcher is ever horizontally scaled to multiple server instances (the spec's Redis pub/sub scaling note in Section 2/9 is about the Socket.io broadcast layer, not this poller).

**Match notification uses Socket.io rooms (`user:{userId}`), not a lookup table.** Each socket joins `user:{userId}` on connect; the poller emits via `io.to(`user:${userId}`)` without needing to track which live socket instance belongs to which user. This also means multiple tabs for the same logged-in user would all receive the match — reasonable default for now, no multi-tab dedupe logic added since nothing in the phase 2 ask called for it.

### Client

**Added `hooks/useSocket.js`, matching the name given as an example in Section 7.** Manages connect/disconnect lifecycle keyed on the auth token — when `token` becomes `null` (logout), the effect cleanup disconnects the socket so no authenticated connection lingers after logout.

**`Queue.jsx` hardcodes a small `LANGUAGES` list (`javascript`, `python`, `java`, `cpp`)** since there's no `/api/problems` or language-catalog endpoint yet to source it from, and the `User` model's `languages` field is a free-form array, not an enum. A `<select>` needs *some* fixed option set for a usable UI; this is a placeholder, not a data model decision — swap for a real source once Problem/language data exists.

**Queue state (`idle` / `waiting` / `matched`) lives in local component state, not `useAuth` or a global store.** It's UI-only, scoped to one component's lifetime, and nothing else in the app needs to read it yet (no navigation into a session room in this phase). Revisit when Phase 3 needs to carry `sessionId` into an editor route.

### Verified before calling Phase 2 done

- `npm install` clean in both `server/` and `client/` after adding `ioredis`/`socket.io` (server) and `socket.io-client` (client).
- `npm run build` in `client/` still succeeds with the new `Queue` component and `useSocket` hook wired in.
- Ran the real server against local MongoDB and Redis (both already running on this machine). Simulated two authenticated `socket.io-client` connections (real signup/login via `curl` for two users, real JWTs) both joining `queue:{javascript}:{beginner}`; within one 3s poll tick both received matching `queue:matched` events with the same `sessionId` and correct `partnerUsername` for each side. Confirmed the Redis list was fully drained (`LPOP` × 2) after the match — no leftover key.
- Verified rejection paths: connecting with no token and with a garbage token both fail the handshake with `connect_error: unauthorized` (never reach `connection`). Joining with an invalid `skillLevel` gets a `queue:error` and does not enter the queue. `queue:join` → `queue:leave` round-trips correctly (`queue:left` received, Redis entry removed).
- Did not repeat the browser click-through check from Phase 1 — same environment limitation (Playwright headless Chromium missing `libnspr4.so`, no sudo). The `Queue` UI (language/skill selects, join/leave buttons, matched panel) has been verified by code review and by the underlying socket flow working end-to-end via script, not by literally rendering it in a browser. Run `client`/`server` locally and click through two logged-in tabs joining the queue for that last check.

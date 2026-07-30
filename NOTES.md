# Build Notes — Phase 1

Log of non-trivial decisions made while building Phase 1 (Express + MongoDB + JWT auth, React login screen). Ordered roughly as built.

## Server

**ES modules over CommonJS.** Set `"type": "module"` in `server/package.json` and used `import`/`export` throughout. All the dependencies (express, mongoose, jsonwebtoken, bcryptjs) support ESM fine, and it keeps the codebase consistent with the client (Vite defaults to ESM). Alternative considered: CommonJS, which is still more common in Express tutorials/boilerplate, but there's no real benefit to it here.

**bcryptjs instead of bcrypt.** `bcrypt` is a native C++ addon that needs to be compiled on install, which is a common source of friction (missing build toolchain, platform mismatches) especially in sandboxed/CI environments. `bcryptjs` is a pure-JS reimplementation — slightly slower, but for auth-request volume at this stage that's irrelevant, and it removes a whole class of install failures.

**JWT holds only the user ID (`sub`), not the full user object.** Keeps the token small and means permission/profile changes don't require reissuing tokens — routes that need user data look it up by ID. Standard practice, but worth stating since the spec's `User` model has several fields that could have been tempting to stuff into the payload.

**Server exits if MongoDB fails to connect on startup.** `index.js` awaits `connectDB()` before calling `app.listen()`, and the top-level `start()` catch does `process.exit(1)` on failure. Rationale: this app has no code paths that work without a DB (every route eventually touches Mongo), so a partially-started server that accepts connections but 500s on everything is worse than a fast, loud failure. Alternative considered: start the HTTP server regardless and let individual routes fail — rejected because it hides the real problem behind misleading 500s instead of a clear startup error.

**No auth middleware / protected routes yet.** The spec's Phase 1 scope is signup/login only — there's no authenticated route to protect yet (that shows up in Phase 2+ when sessions/problems need a logged-in user). Didn't build `middleware/auth.js` speculatively since nothing calls it yet; the folder structure in Section 7 doesn't list one either.

**Signup/login error messages are deliberately generic.** Login returns the same "invalid email or password" whether the email doesn't exist or the password is wrong, to avoid leaking which emails are registered (a common auth footgun). Signup does distinguish duplicate email (409) from validation errors (400) since knowing "this email is taken" is normal signup UX, not a leak in the same sense.

**Added `services/db.js` even though Section 7's example listed `matchmaking.js` and `redisClient.js` under `services/` (both later-phase concerns).** The folder is clearly meant for this kind of infrastructure glue, so a Mongo connection helper fits the intent even though it wasn't named explicitly.

## Client

**No router library.** The spec's `pages/` folder and Phase 1 scope ("React app with login screen") don't call for multi-route navigation yet — there's exactly one screen state that matters right now (logged out vs. logged in), plus a login/signup toggle. Used local component state (`authMode`) instead of pulling in `react-router` for a single-toggle case. Will reconsider once Phase 2+ adds actual pages (queue, session room) that need real URLs.

**Added `hooks/useAuth.js`, not named in the spec's hooks list.** Section 7 shows `useSocket.js` and `useYjsDoc.js` as examples for later phases, not an exhaustive list. Phase 1 needs *some* place to hold auth state (token/user) and persist it to `localStorage`, and a hook is the natural fit given the folder structure already anticipates hooks for cross-cutting concerns.

**Token + user persisted to `localStorage`, not cookies.** Simplest option for a same-origin-during-dev, no-SSR SPA; avoids CSRF-token plumbing that cookie-based auth would need. Trade-off: vulnerable to XSS-based token theft if the app ever renders untrusted HTML — acceptable for now since there's no such surface yet (no markdown/HTML rendering), but worth revisiting if that changes.

**`api.js` is a thin fetch wrapper, not axios.** Two endpoints, both POST, both JSON — didn't justify a dependency for what's a ~15 line wrapper. Revisit if Phase 2+ needs interceptors (e.g. auto-attaching the JWT to every request) or retry logic.

**Deleted the Vite starter boilerplate** (`assets/`, counter button, docs/social links in `App.jsx`) rather than leaving it alongside the real app. It wasn't going to be reused and dead sample code is worse than no code.

## Verified before calling this done

- `npm install` clean in both `server/` and `client/`.
- `npm run build` in `client/` succeeds (production bundle, no import errors — confirms the boilerplate asset removal didn't leave dangling imports).
- Started the server against a real local MongoDB instance (already running on this machine) and hit every auth path with `curl`: health check, signup, duplicate-email signup (409), login with correct password, login with wrong password (401), signup with missing fields (400). All behaved as expected.
- Confirmed the Vite dev server serves `index.html` and `src/main.jsx` correctly (200s, no missing-asset errors).
- **Could not do a real browser render check.** Playwright's Chromium is installed in this environment but its headless-shell binary fails to launch (`libnspr4.so` missing) and there's no `sudo` available to install it. So the login/signup UI has been verified by code review and by confirming the build/dev-server pipeline works end-to-end, but not by literally clicking through it in a browser. If you want that last mile of confidence, run `client` and `server` locally (`npm run dev` in each) and click through signup → logout → login yourself.

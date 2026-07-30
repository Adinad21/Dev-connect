# DevConnect

Real-time collaborative code editor with skill-based matchmaking. See `devconnect_technical_spec.md` for the full design. This repo currently implements **Phase 1** only: Express + MongoDB + JWT auth, and a React login/signup screen.

## Structure

```
devconnect/
├── client/   React + Vite frontend
├── server/   Express + MongoDB backend
```

## Running locally

Requires a local MongoDB instance (or set `MONGODB_URI` to a remote one).

**Server:**
```
cd server
cp .env.example .env   # edit JWT_SECRET at minimum
npm install
npm run dev
```
Runs on `http://localhost:5000`.

**Client:**
```
cd client
cp .env.example .env
npm install
npm run dev
```
Runs on `http://localhost:5173`.

See `NOTES.md` for build decisions and rationale.

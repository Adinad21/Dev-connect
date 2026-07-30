import "dotenv/config";
import http from "node:http";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { connectDB } from "./services/db.js";
import authRoutes from "./routes/auth.js";
import sessionsRoutes from "./routes/sessions.js";
import { registerQueueHandlers } from "./sockets/queueHandler.js";
import { startMatchPoller } from "./services/matchmaking.js";
import { attachYjsServer } from "./services/yjsServer.js";

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/sessions", sessionsRoutes);

app.use((req, res) => {
  res.status(404).json({ error: "not found" });
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: { origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" },
});

io.use((socket, next) => {
  const { token } = socket.handshake.auth;

  if (!token) {
    next(new Error("unauthorized"));
    return;
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.data.userId = payload.sub;
    next();
  } catch {
    next(new Error("unauthorized"));
  }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.data.userId}`);
  registerQueueHandlers(socket, io);
});

attachYjsServer(httpServer, io);

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  startMatchPoller(io);
  httpServer.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});

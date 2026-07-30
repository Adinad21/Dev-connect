import { randomUUID } from "node:crypto";
import redis from "./redisClient.js";
import User from "../models/User.js";
import { registerSession } from "./sessionRegistry.js";

const POLL_INTERVAL_MS = 3000;
const QUEUE_KEY_PATTERN = "queue:*:*";

export const SKILL_LEVELS = ["beginner", "intermediate", "advanced"];

export function queueKey(language, skillLevel) {
  return `queue:${language}:${skillLevel}`;
}

export async function joinQueue(userId, language, skillLevel) {
  const key = queueKey(language, skillLevel);
  await redis.rpush(key, userId);
  return key;
}

export async function leaveQueue(key, userId) {
  if (!key) return;
  await redis.lrem(key, 0, userId);
}

async function findQueueKeys() {
  const keys = [];
  let cursor = "0";
  do {
    const [nextCursor, batch] = await redis.scan(cursor, "MATCH", QUEUE_KEY_PATTERN, "COUNT", 100);
    cursor = nextCursor;
    keys.push(...batch);
  } while (cursor !== "0");
  return keys;
}

async function clearQueueMarker(io, userId) {
  const sockets = await io.in(`user:${userId}`).fetchSockets();
  for (const socket of sockets) {
    socket.data.queueKey = null;
  }
}

async function matchPair(io, userIdA, userIdB, language) {
  const [userA, userB] = await Promise.all([
    User.findById(userIdA).select("username"),
    User.findById(userIdB).select("username"),
  ]);

  if (!userA || !userB) return;

  const sessionId = randomUUID();
  registerSession(sessionId, [userIdA, userIdB], language);

  await Promise.all([clearQueueMarker(io, userIdA), clearQueueMarker(io, userIdB)]);

  io.to(`user:${userIdA}`).emit("queue:matched", {
    sessionId,
    partnerUsername: userB.username,
    problem: null,
  });

  io.to(`user:${userIdB}`).emit("queue:matched", {
    sessionId,
    partnerUsername: userA.username,
    problem: null,
  });
}

async function pollOnce(io) {
  const keys = await findQueueKeys();

  for (const key of keys) {
    const length = await redis.llen(key);
    if (length < 2) continue;

    const userIdA = await redis.lpop(key);
    const userIdB = await redis.lpop(key);

    if (!userIdA || !userIdB) continue;

    const [, language] = key.split(":");
    await matchPair(io, userIdA, userIdB, language);
  }
}

export function startMatchPoller(io) {
  const interval = setInterval(() => {
    pollOnce(io).catch((err) => {
      console.error("Matchmaking poll error:", err.message);
    });
  }, POLL_INTERVAL_MS);

  return () => clearInterval(interval);
}

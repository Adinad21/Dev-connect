import { joinQueue, leaveQueue, SKILL_LEVELS } from "../services/matchmaking.js";

export function registerQueueHandlers(socket) {
  socket.on("queue:join", async ({ language, skillLevel } = {}) => {
    if (socket.data.queueKey) {
      socket.emit("queue:error", { error: "already in queue" });
      return;
    }

    const normalizedLanguage = typeof language === "string" ? language.trim().toLowerCase() : "";

    if (!normalizedLanguage) {
      socket.emit("queue:error", { error: "language is required" });
      return;
    }

    if (!SKILL_LEVELS.includes(skillLevel)) {
      socket.emit("queue:error", { error: `skillLevel must be one of: ${SKILL_LEVELS.join(", ")}` });
      return;
    }

    const key = await joinQueue(socket.data.userId, normalizedLanguage, skillLevel);
    socket.data.queueKey = key;
    socket.emit("queue:joined", { language: normalizedLanguage, skillLevel });
  });

  socket.on("queue:leave", async () => {
    if (!socket.data.queueKey) return;
    await leaveQueue(socket.data.queueKey, socket.data.userId);
    socket.data.queueKey = null;
    socket.emit("queue:left");
  });

  socket.on("disconnect", async () => {
    if (!socket.data.queueKey) return;
    await leaveQueue(socket.data.queueKey, socket.data.userId);
    socket.data.queueKey = null;
  });
}

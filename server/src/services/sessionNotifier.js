import { getSessionInfo } from "./sessionRegistry.js";

export function notifyPartnerLeft(io, sessionId, leavingUserId) {
  const info = getSessionInfo(sessionId);
  if (!info) return;

  for (const userId of info.participants) {
    if (userId !== leavingUserId) {
      io.to(`user:${userId}`).emit("session:partner_left", { sessionId });
    }
  }
}

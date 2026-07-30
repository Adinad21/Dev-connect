const sessions = new Map();

export function registerSession(sessionId, userIds, language) {
  sessions.set(sessionId, {
    participants: new Set(userIds),
    language,
    startedAt: new Date(),
  });
}

export function isSessionParticipant(sessionId, userId) {
  const session = sessions.get(sessionId);
  return session ? session.participants.has(userId) : false;
}

export function getSessionInfo(sessionId) {
  return sessions.get(sessionId);
}

export function clearSession(sessionId) {
  sessions.delete(sessionId);
}

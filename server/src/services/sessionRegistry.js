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

export function getSessionsForUser(userId) {
  const result = [];
  for (const [sessionId, info] of sessions) {
    if (info.participants.has(userId)) {
      result.push(sessionId);
    }
  }
  return result;
}

export function clearSession(sessionId) {
  sessions.delete(sessionId);
}

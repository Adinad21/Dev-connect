const sessions = new Map();

export function registerSession(sessionId, userIds) {
  sessions.set(sessionId, new Set(userIds));
}

export function isSessionParticipant(sessionId, userId) {
  const participants = sessions.get(sessionId);
  return participants ? participants.has(userId) : false;
}

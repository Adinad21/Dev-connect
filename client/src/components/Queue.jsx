import { useEffect, useState } from "react";

const LANGUAGES = ["javascript", "python", "java", "cpp"];
const SKILL_LEVELS = ["beginner", "intermediate", "advanced"];

export default function Queue({ socket, connected }) {
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [skillLevel, setSkillLevel] = useState(SKILL_LEVELS[0]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [match, setMatch] = useState(null);

  useEffect(() => {
    if (!socket) return undefined;

    const handleJoined = () => {
      setStatus("waiting");
      setError("");
    };

    const handleLeft = () => {
      setStatus("idle");
      setMatch(null);
    };

    const handleMatched = (payload) => {
      setStatus("matched");
      setMatch(payload);
    };

    const handleError = (payload) => {
      setError(payload.error);
    };

    socket.on("queue:joined", handleJoined);
    socket.on("queue:left", handleLeft);
    socket.on("queue:matched", handleMatched);
    socket.on("queue:error", handleError);

    return () => {
      socket.off("queue:joined", handleJoined);
      socket.off("queue:left", handleLeft);
      socket.off("queue:matched", handleMatched);
      socket.off("queue:error", handleError);
    };
  }, [socket]);

  const joinQueue = () => {
    setError("");
    socket.emit("queue:join", { language, skillLevel });
  };

  const leaveQueue = () => {
    socket.emit("queue:leave");
  };

  if (status === "matched" && match) {
    return (
      <div className="queue">
        <h2>Matched!</h2>
        <p>
          Paired with <strong>{match.partnerUsername}</strong>
        </p>
        <p className="session-id">Session: {match.sessionId}</p>
      </div>
    );
  }

  return (
    <div className="queue">
      <h2>Find a partner</h2>

      <label htmlFor="language">Language</label>
      <select
        id="language"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        disabled={status === "waiting"}
      >
        {LANGUAGES.map((lang) => (
          <option key={lang} value={lang}>
            {lang}
          </option>
        ))}
      </select>

      <label htmlFor="skillLevel">Skill level</label>
      <select
        id="skillLevel"
        value={skillLevel}
        onChange={(e) => setSkillLevel(e.target.value)}
        disabled={status === "waiting"}
      >
        {SKILL_LEVELS.map((level) => (
          <option key={level} value={level}>
            {level}
          </option>
        ))}
      </select>

      {error && <p className="error">{error}</p>}

      {status === "waiting" ? (
        <>
          <p className="waiting">Waiting for a match...</p>
          <button type="button" onClick={leaveQueue}>
            Leave queue
          </button>
        </>
      ) : (
        <button type="button" onClick={joinQueue} disabled={!connected}>
          Join queue
        </button>
      )}
    </div>
  );
}

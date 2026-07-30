import { useEffect, useRef, useState } from "react";

const LANGUAGES = ["javascript", "python", "java", "cpp"];
const SKILL_LEVELS = ["beginner", "intermediate", "advanced"];
const MATCH_TOAST_MS = 1600;

export default function Queue({ socket, connected, onMatched }) {
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [skillLevel, setSkillLevel] = useState(SKILL_LEVELS[0]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [matchToast, setMatchToast] = useState(null);
  const joinedRef = useRef({ language: null, skillLevel: null });

  useEffect(() => {
    if (!socket) return undefined;

    const handleJoined = () => {
      setStatus("waiting");
      setError("");
    };

    const handleLeft = () => {
      setStatus("idle");
    };

    const handleMatched = (payload) => {
      const enriched = { ...payload, language: joinedRef.current.language };
      setMatchToast(enriched);
      setTimeout(() => onMatched(enriched), MATCH_TOAST_MS);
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
  }, [socket, onMatched]);

  const joinQueue = () => {
    setError("");
    joinedRef.current = { language, skillLevel };
    socket.emit("queue:join", { language, skillLevel });
  };

  const leaveQueue = () => {
    socket.emit("queue:leave");
  };

  return (
    <div className="queue">
      {matchToast && <div className="toast">Matched with {matchToast.partnerUsername}!</div>}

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
          <button type="button" className="btn btn-secondary" onClick={leaveQueue}>
            Leave queue
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-primary" onClick={joinQueue} disabled={!connected}>
          Join queue
        </button>
      )}
    </div>
  );
}

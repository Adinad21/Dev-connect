import { useEffect, useState } from "react";
import { useYjsDoc } from "../hooks/useYjsDoc.js";
import Editor from "./Editor.jsx";

export default function SessionRoom({ sessionId, partnerUsername, language, token, username, socket, onLeave }) {
  const { ydoc, provider, connected } = useYjsDoc(sessionId, token);
  const [partnerLeft, setPartnerLeft] = useState(false);

  useEffect(() => {
    if (!socket) return undefined;

    const handlePartnerLeft = (payload) => {
      if (payload.sessionId === sessionId) {
        setPartnerLeft(true);
      }
    };

    socket.on("session:partner_left", handlePartnerLeft);

    return () => {
      socket.off("session:partner_left", handlePartnerLeft);
    };
  }, [socket, sessionId]);

  return (
    <div className="session-room">
      <div className="session-header">
        <div>
          <h2>Session with {partnerUsername}</h2>
          <span className="session-meta">
            {language} · {connected ? "synced" : "connecting..."}
          </span>
        </div>
        <button type="button" onClick={onLeave}>
          {partnerLeft ? "Back to queue" : "Leave session"}
        </button>
      </div>
      {partnerLeft && (
        <div className="session-banner">
          {partnerUsername} has left this session. You can keep working or leave whenever you're ready.
        </div>
      )}
      <div className="session-editor">
        {ydoc && provider ? (
          <Editor ydoc={ydoc} provider={provider} language={language} username={username} />
        ) : (
          <p className="waiting">Connecting to session...</p>
        )}
      </div>
    </div>
  );
}

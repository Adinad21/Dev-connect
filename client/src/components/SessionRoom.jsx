import { useEffect, useState } from "react";
import { useYjsDoc } from "../hooks/useYjsDoc.js";
import Editor from "./Editor.jsx";

export default function SessionRoom({ sessionId, partnerUsername, language, token, username, socket, onLeave }) {
  const { ydoc, provider, connected } = useYjsDoc(sessionId, token);
  const [partnerLeft, setPartnerLeft] = useState(false);
  const [partnerOnline, setPartnerOnline] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);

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

  useEffect(() => {
    if (!provider) return undefined;

    const awareness = provider.awareness;

    const handleChange = () => {
      const remoteStates = Array.from(awareness.getStates().entries()).filter(
        ([clientId]) => clientId !== awareness.clientID,
      );
      setPartnerOnline(remoteStates.length > 0);
      setPartnerTyping(remoteStates.some(([, state]) => state.typing));
    };

    awareness.on("change", handleChange);
    handleChange();

    return () => {
      awareness.off("change", handleChange);
      setPartnerOnline(false);
      setPartnerTyping(false);
    };
  }, [provider]);

  return (
    <div className="session-room">
      <div className="session-header">
        <div>
          <h2>
            Session with {partnerUsername}
            <span
              className={`presence-dot ${partnerOnline ? "online" : ""}`}
              title={partnerOnline ? "online" : "offline"}
            />
          </h2>
          <span className="session-meta">
            {language} · {connected ? "synced" : "connecting..."}
            {partnerTyping && <span className="typing-indicator"> · {partnerUsername} is typing…</span>}
          </span>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => setConfirmingLeave(true)}>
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
      {confirmingLeave && (
        <div className="dialog-overlay">
          <div className="dialog">
            <p>{partnerLeft ? "Leave this session?" : "Leave this session? Your partner will be notified."}</p>
            <div className="dialog-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmingLeave(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={onLeave}>
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useYjsDoc } from "../hooks/useYjsDoc.js";
import Editor from "./Editor.jsx";

export default function SessionRoom({ sessionId, partnerUsername, language, token, username, onLeave }) {
  const { ydoc, provider, connected } = useYjsDoc(sessionId, token);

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
          Leave session
        </button>
      </div>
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

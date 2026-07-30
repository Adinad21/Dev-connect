import { useState } from "react";
import { useAuth } from "./hooks/useAuth.js";
import { useSocket } from "./hooks/useSocket.js";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Queue from "./components/Queue.jsx";
import SessionRoom from "./components/SessionRoom.jsx";
import "./App.css";

function App() {
  const { user, token, login, signup, logout } = useAuth();
  const [authMode, setAuthMode] = useState("login");
  const { socket, connected } = useSocket(token);
  const [match, setMatch] = useState(null);

  const handleLogout = () => {
    logout();
    setMatch(null);
  };

  if (user && match) {
    return (
      <SessionRoom
        sessionId={match.sessionId}
        partnerUsername={match.partnerUsername}
        language={match.language}
        token={token}
        username={user.username}
        socket={socket}
        onLeave={() => setMatch(null)}
      />
    );
  }

  return (
    <div className="app-shell">
      <div className="brand">DevConnect</div>

      {user ? (
        <div className="auth-card">
          <h1>Welcome, {user.username}</h1>
          <p>{user.email}</p>
          <button type="button" className="btn btn-secondary btn-block" onClick={handleLogout}>
            Log out
          </button>
          <Queue socket={socket} connected={connected} onMatched={setMatch} />
        </div>
      ) : authMode === "login" ? (
        <Login onLogin={login} onSwitchToSignup={() => setAuthMode("signup")} />
      ) : (
        <Signup onSignup={signup} onSwitchToLogin={() => setAuthMode("login")} />
      )}
    </div>
  );
}

export default App;

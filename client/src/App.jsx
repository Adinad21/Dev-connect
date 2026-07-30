import { useState } from "react";
import { useAuth } from "./hooks/useAuth.js";
import { useSocket } from "./hooks/useSocket.js";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Queue from "./components/Queue.jsx";
import "./App.css";

function App() {
  const { user, token, login, signup, logout } = useAuth();
  const [authMode, setAuthMode] = useState("login");
  const { socket, connected } = useSocket(token);

  if (user) {
    return (
      <div className="auth-card">
        <h1>Welcome, {user.username}</h1>
        <p>{user.email}</p>
        <button type="button" onClick={logout}>
          Log out
        </button>
        <Queue socket={socket} connected={connected} />
      </div>
    );
  }

  return authMode === "login" ? (
    <Login onLogin={login} onSwitchToSignup={() => setAuthMode("signup")} />
  ) : (
    <Signup onSignup={signup} onSwitchToLogin={() => setAuthMode("login")} />
  );
}

export default App;

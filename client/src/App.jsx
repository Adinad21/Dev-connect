import { useState } from "react";
import { useAuth } from "./hooks/useAuth.js";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import "./App.css";

function App() {
  const { user, login, signup, logout } = useAuth();
  const [authMode, setAuthMode] = useState("login");

  if (user) {
    return (
      <div className="auth-card">
        <h1>Welcome, {user.username}</h1>
        <p>{user.email}</p>
        <button type="button" onClick={logout}>
          Log out
        </button>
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

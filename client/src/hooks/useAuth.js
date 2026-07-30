import { useCallback, useState } from "react";
import * as api from "../api.js";

const TOKEN_KEY = "devconnect_token";
const USER_KEY = "devconnect_user";

export function useAuth() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem(USER_KEY);
    return stored ? JSON.parse(stored) : null;
  });

  const persist = (data) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
  };

  const login = useCallback(async (credentials) => {
    const data = await api.login(credentials);
    persist(data);
  }, []);

  const signup = useCallback(async (details) => {
    const data = await api.signup(details);
    persist(data);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  return { token, user, login, signup, logout };
}

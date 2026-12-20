import { createContext, useContext, useEffect, useMemo, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("mis_user") || "null"); }
    catch { return null; }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("mis_token")));

  // Always refresh the signed-in user's permissions from the server.
  // This keeps the employee sidebar in sync when System Admin changes access
  // while the employee still has the application open.
  const refreshUser = async () => {
    const token = localStorage.getItem("mis_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      localStorage.setItem("mis_user", JSON.stringify(data.user));
      return data.user;
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem("mis_token");
        localStorage.removeItem("mis_user");
        setUser(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();

    const handleWindowFocus = () => refreshUser();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshUser();
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("mis_token", data.token);
    localStorage.setItem("mis_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("mis_token");
    localStorage.removeItem("mis_user");
    setUser(null);
  };

  const value = useMemo(() => ({ user, loading, login, logout, setUser, refreshUser }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

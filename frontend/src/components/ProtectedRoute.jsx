import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import LoadingSpinner from "./LoadingSpinner";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="screen-loader"><LoadingSpinner size="xl" label="Loading your workspace…" /></div>;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

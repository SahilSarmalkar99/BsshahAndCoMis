import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./components/AppLayout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import MasterPage from "./pages/MasterPage";
import TransactionRoute from "./pages/TransactionRoute";
import ReportsPage from "./pages/ReportsPage";
import TallyIntegrationPage from "./pages/TallyIntegrationPage";
import TallyModulePage from "./pages/TallyModulePage";
import TallyDataPage from "./pages/TallyDataPage";
import { useAuth } from "./context/AuthContext";

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to="/" replace />;
}

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route element={<AppLayout/>}>
        <Route index element={<Dashboard/>}/>
        <Route path="employees" element={<Employees/>}/>
        <Route path="master/:moduleKey" element={<MasterPage/>}/>
        <Route path="transactions/:moduleKey" element={<TransactionRoute/>}/>
        <Route path="reports/:reportKey" element={<ReportsPage/>}/>
        <Route path="tally" element={<TallyIntegrationPage/>}/>
        <Route path="tally/data/:view" element={<TallyDataPage/>}/>
        <Route path="tally/automations" element={<TallyDataPage/>}/>
        <Route path="tally/*" element={<TallyModulePage/>}/>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>;
}

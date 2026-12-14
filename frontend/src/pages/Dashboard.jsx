import { ArrowUpRight, ShieldCheck, Boxes, UserRound, KeyRound, Users } from "lucide-react";
import { useEffect, useState } from "react";
import api from "../services/api";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { MODULES, TRANSACTION_MODULES, visibleModules, visibleTransactions, can } from "../utils/modules";

export default function Dashboard() {
  const { user } = useAuth();
  const [presentCount, setPresentCount] = useState(null);
  useEffect(() => { if (user?.role === "ADMIN") api.get("/workflows/daily-planning/present-count").then(r => setPresentCount(r.data.presentCount)).catch(() => setPresentCount(0)); }, [user?.role]);
  const modules = visibleModules(user);
  const transactions = visibleTransactions(user);
  const allSections = [...modules, ...transactions];
  const groups = [...new Set(allSections.map((m) => m.group))];

  return <div className="page-enter space-y-7">
    <div className="page-heading">
      <div><div className="eyebrow dark"><span/> YOUR WORKSPACE</div><h1>Good to see you, {user?.name?.split(" ")[0]}.</h1><p>Here’s what’s available in your MIS workspace today.</p></div>
      <div className="role-pill"><ShieldCheck size={15}/>{user?.role === "ADMIN" ? "Administrator access" : "Employee access"}</div>
    </div>
    <div className="stat-grid grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className="stat-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="stat-icon purple"><Boxes size={19}/></div><span>Available sections</span><strong>{user?.role === "ADMIN" ? MODULES.length + TRANSACTION_MODULES.length : allSections.length}</strong><small>Based on your access</small></div>
      <div className="stat-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="stat-icon blue"><KeyRound size={19}/></div><span>Access groups</span><strong>{user?.role === "ADMIN" ? "All" : groups.length}</strong><small>Visible headings</small></div>
      <div className="stat-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="stat-icon green"><UserRound size={19}/></div><span>Account type</span><strong>{user?.role === "ADMIN" ? "Admin" : user?.role === "PARTNER" ? "Partner" : "Employee"}</strong><small>{user?.email}</small></div>
      {user?.role === "ADMIN" && <div className="stat-card min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="stat-icon blue"><Users size={19}/></div><span>Employees present today</span><strong>{presentCount === null ? "—" : presentCount}</strong><small>Based on daily planning submissions</small></div>}
    </div>
    {user?.role === "ADMIN" && <div className="admin-banner flex flex-col items-start gap-4 rounded-xl border border-orange-100 bg-orange-50/70 p-5 sm:flex-row sm:items-center"><div className="banner-icon"><ShieldCheck size={21}/></div><div><strong>You have full administrative access</strong><p>Create employee accounts and decide exactly which sections and actions each employee can access.</p></div><Link to="/employees" className="banner-link">Manage access <ArrowUpRight size={16}/></Link></div>}
    <div className="section-heading"><div><h2>Available sections</h2><p>Only sections enabled for your account are shown.</p></div><span className="count-label">{allSections.length} SECTIONS</span></div>
    {groups.length ? groups.map((group) => <section className="module-group mb-7" key={group}>
      <h3>{group}</h3>
      <div className="module-grid grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {modules.filter((m) => m.group === group).map((m) => <Link to={`/master/${m.key}`} className="module-card flex min-h-[76px] items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md" key={m.key}>
          <div className="module-card-icon"><Boxes size={18}/></div><div className="module-card-copy"><strong>{m.label}</strong><span>{can(user,m.key,"create") ? "View and manage records" : "View records"}</span></div><ArrowUpRight size={16} className="module-arrow"/>
        </Link>)}
        {transactions.filter((m) => m.group === group).map((m) => <Link to={`/transactions/${m.key}`} className="module-card flex min-h-[76px] items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md" key={m.key}>
          <div className="module-card-icon"><Boxes size={18}/></div><div className="module-card-copy"><strong>{m.label}</strong><span>{can(user,m.key,"create") ? "View and manage records" : "View records"}</span></div><ArrowUpRight size={16} className="module-arrow"/>
        </Link>)}
      </div>
    </section>) : <div className="empty-state"><KeyRound size={24}/><h3>No sections assigned yet</h3><p>Contact your administrator to request access to the required MIS sections.</p></div>}
  </div>;
}

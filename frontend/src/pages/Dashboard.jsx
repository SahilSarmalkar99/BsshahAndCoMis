import { ArrowUpRight, ShieldCheck, Boxes, UserRound, KeyRound, Users, CalendarDays, Clock3, Check, X, RefreshCw, ClipboardList, Activity } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import api from "../services/api";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { MODULES, TRANSACTION_MODULES, visibleModules, visibleTransactions, can } from "../utils/modules";

const dateLabel = value => value ? new Date(value).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}) : "—";
export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [presentCount, setPresentCount] = useState(null);
  const [lateRequests,setLateRequests]=useState([]);
  const [reviewBusy,setReviewBusy]=useState({});
  const [reviewNote,setReviewNote]=useState({});
  const [dashboardError,setDashboardError]=useState("");
  const [overtimeModal,setOvertimeModal]=useState(false);
  const [overtimeBusy,setOvertimeBusy]=useState(false);
  const [overtimeError,setOvertimeError]=useState("");
  const [overtimeSuccess,setOvertimeSuccess]=useState("");
  const [overtimeForm,setOvertimeForm]=useState({workDate:new Date().toISOString().slice(0,10),fromTime:"18:00",toTime:"19:00",reason:""});
  const loadAdminOverview=async()=>{
    if(!isAdmin)return;
    try{
      const [present,requests]=await Promise.all([
        api.get("/workflows/daily-planning/present-count").catch(()=>({data:{presentCount:0}})),
        api.get("/workflows/previous-time-sheet-requests",{params:{status:"PENDING"}}).catch(()=>({data:{data:[]}}))
      ]);
      setPresentCount(present.data.presentCount??0);
      setLateRequests(requests.data.data||[]);
      setDashboardError("");
    }catch{setDashboardError("Unable to refresh all overview data.");}
  };
  useEffect(()=>{loadAdminOverview();},[user?.role]);
  const reviewLateRequest=async(id,decision)=>{
    setReviewBusy(v=>({...v,[id]:true}));
    try{await api.post(`/workflows/previous-time-sheet-requests/${id}/review`,{decision,remarks:reviewNote[id]||""});await loadAdminOverview();}
    catch(e){setDashboardError(e.response?.data?.message||"Unable to review request.");}
    finally{setReviewBusy(v=>({...v,[id]:false}));}
  };
  const submitOvertimeRequest=async(e)=>{
    e.preventDefault();setOvertimeBusy(true);setOvertimeError("");setOvertimeSuccess("");
    try{
      await api.post("/workflows/overtime-requests",overtimeForm);
      setOvertimeModal(false);setOvertimeForm({workDate:new Date().toISOString().slice(0,10),fromTime:"18:00",toTime:"19:00",reason:""});
      setOvertimeSuccess("Your overtime request has been submitted to HR/Admin/Partners for approval.");
    }catch(err){setOvertimeError(err.response?.data?.message||"Unable to submit overtime request.");}
    finally{setOvertimeBusy(false);}
  };
  const modules = visibleModules(user);
  const transactions = visibleTransactions(user);
  const allSections = [...modules, ...transactions];
  const groups = [...new Set(allSections.map((m) => m.group))];
  const accountLabel = user?.role === "ADMIN" ? "System Admin" : user?.role === "PARTNER" ? "Partner" : "Employee";
  const quickLinks = [
    {to:"/transactions/daily-time-sheet",label:"Daily time sheet",sub:"Record today's work",icon:Clock3},
    {to:"/transactions/assignment-registration",label:"Assignment registration",sub:"Create and track assignments",icon:ClipboardList},
    {to:"/reports",label:"Reports",sub:"Review MIS reports",icon:Activity}
  ];
  return <div className="page-enter space-y-6 dashboard-home">
    <section className="dashboard-hero">
      <div><div className="eyebrow"><span/> MIS WORKSPACE / OVERVIEW</div><h1>Good to see you, {user?.name?.split(" ")[0]}.</h1><p>Your operational snapshot and shortcuts for today's work.</p><div className="dashboard-date"><CalendarDays size={15}/>{new Date().toLocaleDateString("en-IN",{weekday:"long",day:"2-digit",month:"long",year:"numeric"})}</div></div>
      <div className="dashboard-hero-mark"><Activity size={32}/><span>{accountLabel}</span></div>
    </section>
    <section className="dashboard-kpi-grid">
      <div className="dashboard-kpi"><span>Accessible sections</span><strong>{allSections.length}</strong><small>Based on your permissions</small><div className="dashboard-kpi-icon"><Boxes size={18}/></div></div>
      <div className="dashboard-kpi"><span>Workspace groups</span><strong>{groups.length}</strong><small>Organised work areas</small><div className="dashboard-kpi-icon"><KeyRound size={18}/></div></div>
      <div className="dashboard-kpi"><span>Account type</span><strong>{accountLabel}</strong><small>{user?.email||"Signed-in account"}</small><div className="dashboard-kpi-icon"><UserRound size={18}/></div></div>
      {isAdmin&&<div className="dashboard-kpi"><span>Employees present today</span><strong>{presentCount===null?"—":presentCount}</strong><small>Based on daily planning submissions</small><div className="dashboard-kpi-icon"><Users size={18}/></div></div>}
    </section>
    <section className="dashboard-main-grid">
      <div className="dashboard-panel dashboard-shortcuts"><div className="dashboard-panel-heading"><div><h2>Quick access</h2><p>Jump straight into frequently used areas.</p></div><ArrowUpRight size={18}/></div><div className="dashboard-shortcut-list">{quickLinks.filter(x=>x.to!=="/reports"||allSections.length>0).map(item=><Link to={item.to} key={item.to}><span className="dashboard-shortcut-icon"><item.icon size={18}/></span><span><strong>{item.label}</strong><small>{item.sub}</small></span><ArrowUpRight size={16}/></Link>)}<button type="button" onClick={()=>{setOvertimeError("");setOvertimeSuccess("");setOvertimeModal(true);}}><span className="dashboard-shortcut-icon"><Clock3 size={18}/></span><span><strong>Request overtime</strong><small>Submit extra working hours for approval</small></span><ArrowUpRight size={16}/></button></div></div>
      <div className="dashboard-panel dashboard-access-panel"><div className="dashboard-panel-heading"><div><h2>Access & account</h2><p>Your current workspace permissions.</p></div><ShieldCheck size={19}/></div><div className="dashboard-account-row"><span>Signed in as</span><strong>{user?.name||"User"}</strong></div><div className="dashboard-account-row"><span>Access level</span><strong>{accountLabel}</strong></div><div className="dashboard-account-row"><span>Visible work areas</span><strong>{allSections.length}</strong></div>{isAdmin&&<Link to="/employees" className="dashboard-manage-link">Manage employee access <ArrowUpRight size={15}/></Link>}</div>
    </section>
    {overtimeSuccess&&<div className="timesheet-date-notice approved"><Check size={17}/><span>{overtimeSuccess}</span><button type="button" onClick={()=>setOvertimeSuccess("")} aria-label="Dismiss notice"><X size={15}/></button></div>}
    {overtimeModal&&createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setOvertimeModal(false);}}><div className="form-modal overtime-billing-modal"><div className="modal-header"><div><div className="form-kicker">TIME & ATTENDANCE</div><h2>Request overtime</h2><p>Submit the extra working hours and purpose for approval by HR, System Admin or Partners.</p></div><button type="button" className="icon-button" onClick={()=>setOvertimeModal(false)} aria-label="Close overtime request">×</button></div><form onSubmit={submitOvertimeRequest}><section className="overtime-form-panel"><h3>Overtime details</h3><div className="form-grid"><div className="form-field"><label>Work date *</label><input type="date" required value={overtimeForm.workDate} onChange={e=>setOvertimeForm(v=>({...v,workDate:e.target.value}))}/></div><div className="form-field"><label>From time *</label><input type="time" required value={overtimeForm.fromTime} onChange={e=>setOvertimeForm(v=>({...v,fromTime:e.target.value}))}/></div><div className="form-field"><label>To time *</label><input type="time" required value={overtimeForm.toTime} onChange={e=>setOvertimeForm(v=>({...v,toTime:e.target.value}))}/></div><div className="form-field form-field-full"><label>Purpose / work details *</label><textarea required rows="4" value={overtimeForm.reason} onChange={e=>setOvertimeForm(v=>({...v,reason:e.target.value}))} placeholder="Explain why overtime is required and what work will be completed."/></div></div>{overtimeError&&<div className="error-message" role="alert">{overtimeError}</div>}</section><div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setOvertimeModal(false)}>Cancel</button><button className="primary-button" disabled={overtimeBusy}>{overtimeBusy?"Submitting…":"Submit overtime request"}</button></div></form></div></div>,document.body)}
    {isAdmin&&<section className="dashboard-panel dashboard-approval-panel"><div className="dashboard-panel-heading"><div><h2>Previous-day time sheet requests</h2><p>System Admin approval is required before employees can enter a past date.</p></div><div className="flex items-center gap-2"><span className="dashboard-pending-count">{lateRequests.length} pending</span><button className="icon-button" onClick={loadAdminOverview} aria-label="Refresh previous-day requests"><RefreshCw size={15}/></button></div></div>
      {dashboardError&&<p className="dashboard-error">{dashboardError}</p>}
      {!lateRequests.length?<div className="dashboard-empty"><Check size={18}/><span>No previous-day requests are waiting for approval.</span></div>:<div className="dashboard-request-list">{lateRequests.map(r=><article className="dashboard-request-row" key={r._id}><div className="dashboard-request-person"><span className="dashboard-request-avatar">{(r.employee?.name||"E").split(/\s+/).map(x=>x[0]).slice(0,2).join("").toUpperCase()}</span><div><strong>{r.employee?.name||"Employee"}</strong><small>{r.employee?.employeeCode||"Employee"} · Requested {dateLabel(r.createdAt)}</small></div></div><div className="dashboard-request-date"><span>Work date</span><strong>{dateLabel(r.workDate)}</strong></div><p className="dashboard-request-reason">{r.reason}</p><div className="dashboard-request-actions"><input aria-label="Review remarks" placeholder="Optional remarks" value={reviewNote[r._id]||""} onChange={e=>setReviewNote(v=>({...v,[r._id]:e.target.value}))}/><button className="dashboard-approve" disabled={reviewBusy[r._id]} onClick={()=>reviewLateRequest(r._id,"APPROVED")}><Check size={14}/>Approve</button><button className="dashboard-reject" disabled={reviewBusy[r._id]} onClick={()=>reviewLateRequest(r._id,"REJECTED")}><X size={14}/>Reject</button></div></article>)}</div>}
    </section>}
    <section className="dashboard-sections"><div className="dashboard-section-heading"><div><h2>Workspace sections</h2><p>Only sections enabled for your account are shown.</p></div><span>{allSections.length} SECTIONS</span></div>
      {groups.length?groups.map(group=><section className="dashboard-module-group" key={group}><h3>{group}</h3><div className="dashboard-module-grid">{modules.filter(m=>m.group===group).map(m=><Link to={`/master/${m.key}`} className="dashboard-module-card" key={m.key}><span><Boxes size={17}/></span><div><strong>{m.label}</strong><small>{can(user,m.key,"create")?"View and manage records":"View records"}</small></div><ArrowUpRight size={16}/></Link>)}{transactions.filter(m=>m.group===group).map(m=><Link to={`/transactions/${m.key}`} className="dashboard-module-card" key={m.key}><span><Boxes size={17}/></span><div><strong>{m.label}</strong><small>{can(user,m.key,"create")?"View and manage records":"View records"}</small></div><ArrowUpRight size={16}/></Link>)}</div></section>):<div className="dashboard-empty">No sections assigned yet. Contact your administrator to request access.</div>}
    </section>
  </div>;
}

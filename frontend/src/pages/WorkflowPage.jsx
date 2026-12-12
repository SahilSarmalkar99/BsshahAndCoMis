import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { Plus, Search, Download, Check, X, RefreshCw, Clock3, CalendarDays, UserRound, BriefcaseBusiness } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { validateRequiredFields, clearFieldValidation } from "../utils/validateForm";

const today=()=>new Date().toISOString().slice(0,10);
const dateOnly=(v)=>v?new Date(v).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—";
const initials=(name="")=>name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"U";
function downloadCsv(name, rows) {
  const csv=rows.map(row=>row.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
function Status({value}) { const status=(value||"PENDING").toLowerCase();return <span className={`workflow-status ${status}`}>{value||"PENDING"}</span>; }
export default function WorkflowPage(){
 const {moduleKey}=useParams();const {user}=useAuth();
 const [rows,setRows]=useState([]),[employees,setEmployees]=useState([]),[myEmployee,setMyEmployee]=useState(null),[departments,setDepartments]=useState([]),[designations,setDesignations]=useState([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[search,setSearch]=useState("");
 const [date,setDate]=useState(today()),[employeeFilter,setEmployeeFilter]=useState(""),[departmentFilter,setDepartmentFilter]=useState("");
 const [modal,setModal]=useState(false),[saving,setSaving]=useState(false);
 const [form,setForm]=useState({});
 const [remarks,setRemarks]=useState({});
 const isAdmin=user?.role==="ADMIN",isPartner=user?.role==="PARTNER";
 const planning=moduleKey==="daily-time-sheet",leaveApply=moduleKey==="leave-application",leaveApproval=moduleKey==="leave-approval",assignmentApproval=moduleKey==="assignment-approval",allotment=moduleKey==="assignment-allotment",overtime=moduleKey==="daily-overtime-approval";
 const titles={"daily-time-sheet":"Daily Planning Sheet","leave-application":"Leave Application","leave-approval":"Leave Approval","assignment-approval":"Assignment Approval","assignment-allotment":"Assignment Allotment","daily-overtime-approval":"Overtime Requests & Approval"};
 const title=titles[moduleKey]||"Workflow";
 const description=planning?(isAdmin?"Submit your own daily work plan under any active department and review the team's plans.":"Submit your daily work plan."):leaveApply?"Apply for leave and track the approval status.":leaveApproval?"Review leave applications assigned to your Admin, Partner or HR approval account.":overtime?"Submit overtime requests and review employee overtime.":assignmentApproval?"Review submitted assignments before allotment.":"Assign approved assignments to a partner.";

 const load=async()=>{
  setLoading(true);setError("");
  try{
   let response;
   if(planning) response=await api.get("/workflows/daily-planning",{params:{date,employeeId:employeeFilter||undefined,department:departmentFilter||undefined}});
   else if(leaveApply||leaveApproval) response=await api.get("/workflows/leave-applications",{params:{status:"ALL",view:leaveApproval?"approvals":"mine"}});
   else if(overtime) response=await api.get("/workflows/overtime-requests",{params:{status:isAdmin?"ALL":"ALL",date:undefined}});
   else if(assignmentApproval) response=await api.get("/workflows/assignment-approvals");
   else if(allotment) response=await api.get("/workflows/approved-assignments");
   setRows(response?.data?.data||[]);
  }catch(e){setError(e.response?.data?.message||"Unable to load records.");}finally{setLoading(false);}
 };
 useEffect(()=>{load();},[moduleKey,date,employeeFilter,departmentFilter]);
 useEffect(()=>{
  if(!leaveApproval) return;
  const refreshApprovals=async()=>{
   try{
    const response=await api.get("/workflows/leave-applications",{params:{status:"ALL",view:"approvals"}});
    setRows(response.data.data||[]);
   }catch(e){/* Keep the last successfully loaded approval board visible. */}
  };
  const timer=window.setInterval(refreshApprovals,5000);
  return()=>window.clearInterval(timer);
 },[leaveApproval,user?.id]);
 useEffect(()=>{if(!modal)return;const prev=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=prev;};},[modal]);
 useEffect(()=>{
  let active=true;
  const loadProfile=async()=>{
   // Employee accounts only need their own linked master record. The
   // Employees/Departments/Designations master endpoints are intentionally
   // restricted and must not be called by ordinary employee accounts.
   if(isAdmin){
    const [e,d,des]=await Promise.all([
     api.get("/masters/employees",{params:{status:"ACTIVE",limit:300}}).catch(()=>({data:{data:[]}})),
     api.get("/masters/departments",{params:{status:"ACTIVE",limit:200}}).catch(()=>({data:{data:[]}})),
     api.get("/masters/designations",{params:{status:"ACTIVE",limit:300}}).catch(()=>({data:{data:[]}}))
    ]);
    if(active){setMyEmployee(null);setEmployees(e.data.data||[]);setDepartments(d.data.data||[]);setDesignations(des.data.data||[]);}
   } else if(user?.role==="EMPLOYEE"){
    const me=await api.get("/workflows/my-employee").catch(()=>({data:{data:null}}));
    if(active){
     const employee=me.data.data;
     setMyEmployee(employee);
     setDepartments(employee?.department? [employee.department] : []);
     setDesignations(employee?.designation? [employee.designation] : []);
    }
   }
  };
  loadProfile();
  return()=>{active=false;};
 },[user?.id,user?.role]);
 const open=()=>{
  setError("");
  if(planning)setForm({workDate:date,startTime:"09:00",endTime:"18:00",task:"",department:(myEmployee?.department?._id||myEmployee?.department||"")});
  else if(leaveApply)setForm({employeeId:"",leaveType:"FULL_DAY",earlyGoingTime:"",leaveFrom:today(),leaveTo:today(),contactNo:"",reason:""});
  else if(overtime)setForm({employeeId:"",workDate:today(),fromTime:"18:00",toTime:"20:00",reason:""});
  setModal(true);
 };
 const submit=async(e)=>{
  e.preventDefault();setSaving(true);setError("");
  try{
   if(planning)await api.post("/workflows/daily-planning",{...form,workDate:date,department:isAdmin?form.department:undefined});
   else if(leaveApply)await api.post("/workflows/leave-applications",form);
   else if(overtime)await api.post("/workflows/overtime-requests",form);
   setModal(false);await load();
  }catch(err){setError(err.response?.data?.message||"Unable to save request.");}finally{setSaving(false);}
 };
 const review=async(id,decision,kind)=>{
  try{
   const url=kind==="leave"?`/workflows/leave-applications/${id}/review`:kind==="overtime"?`/workflows/overtime-requests/${id}/review`:`/workflows/assignments/${id}/review`;
   await api.post(url,{decision,remarks:remarks[id]||""});await load();
  }catch(e){setError(e.response?.data?.message||"Review failed.");}
 };
 const filtered=useMemo(()=>rows.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase())),[rows,search]);
 const exportRows=()=>{
  if(planning)downloadCsv(`daily-planning-${date}.csv`,[["Employee","Employee Code","Date","Start","End","Task","Department"],...filtered.map(r=>[r.employee?.name,r.employee?.employeeCode,dateOnly(r.workDate),r.startTime,r.endTime,r.task,r.department?.name])]);
  else if(leaveApply||leaveApproval)downloadCsv("leave-applications.csv",[["Application No","Date","Employee","Designation","Type","From","To","Contact","Reason","Partner","Admin"],...filtered.map(r=>[r.applicationNo,dateOnly(r.applicationDate),r.employee?.name,r.designation?.name,r.leaveType,dateOnly(r.leaveFrom),dateOnly(r.leaveTo),r.contactNo,r.reason,r.partnerStatus,r.adminStatus])]);
  else downloadCsv("overtime-requests.csv",[["Employee","Date","From","To","Reason","Status","Remarks"],...filtered.map(r=>[r.employee?.name,dateOnly(r.workDate),r.fromTime,r.toTime,r.reason,r.status,r.remarks])]);
 };
 const canApply=planning?true:leaveApply?true:overtime?true:false;
 const pendingOvertime=filtered.filter(r=>r.status==="PENDING").length;
 const pendingLeave=filtered.filter(r=>(r.reviewerApprovals||[]).some(a=>a.status==="PENDING") || (!(r.reviewerApprovals||[]).length&&(r.partnerStatus==="PENDING"||r.adminStatus==="PENDING"))).length;
 const currentUserId=String(user?.id||user?._id||"");
 const canReviewLeave=isAdmin||isPartner||(user?.permissions||[]).some(item=>item.module==="leave-approval"&&item.actions?.includes("update"));
 const reviewLeaveAllowed=(r)=>{
  if(!leaveApproval || !canReviewLeave || String(r.submittedBy||"")===currentUserId) return false;
  const roster=r.reviewerApprovals||[];
  if(roster.length) return roster.some(item=>String(item.userId)===currentUserId&&item.status==="PENDING");
  // Legacy applications retain their original two-stage review controls.
  return (isPartner&&r.partnerStatus==="PENDING") ||
    (isAdmin&&r.partnerStatus==="APPROVED"&&r.adminStatus==="PENDING");
 };

 return <div className="page-enter workflow-page">
  <div className="page-heading workflow-heading">
   <div><div className="eyebrow dark"><span/> TRANSACTIONS / {planning?"TIME & ATTENDANCE":leaveApply||leaveApproval?"LEAVE & HOLIDAYS":"WORKFLOW"}</div><h1>{title}</h1><p>{description}</p></div>
   {canApply&&<button className="primary-button" onClick={open}><Plus size={17}/>{planning?"Add daily plan":leaveApply?"Apply for leave":overtime?"Apply for overtime":"New request"}</button>}
  </div>

  <div className="workflow-toolbar">
   <div className="search-box"><Search size={16}/><input placeholder="Search by employee, task or details…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
   <div className="workflow-filters">
    {planning&&<><input aria-label="Planning date" type="date" value={date} onChange={e=>setDate(e.target.value)}/>{isAdmin&&<select value={employeeFilter} onChange={e=>setEmployeeFilter(e.target.value)}><option value="">All employees</option>{employees.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select>}<select value={departmentFilter} onChange={e=>setDepartmentFilter(e.target.value)}><option value="">All departments</option>{departments.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select></>}
    <button className="secondary-button" onClick={exportRows}><Download size={15}/> Export for Excel</button><button className="icon-button" onClick={load} aria-label="Refresh"><RefreshCw size={16}/></button>
   </div>
  </div>
  {error&&<div className="error-message">{error}</div>}

  {planning&&<div className="workflow-summary-grid">
   <div className="workflow-summary"><div className="workflow-summary-icon"><UserRound size={18}/></div><div><span>{isAdmin?"Team plans submitted":"Your daily plan"}</span><strong>{filtered.length}</strong><small>{dateOnly(date)}</small></div></div>
   <div className="workflow-summary"><div className="workflow-summary-icon green"><CalendarDays size={18}/></div><div><span>Planning status</span><strong>{filtered.length?"Submitted":"Not submitted"}</strong><small>{isAdmin?"Daily plans across the team":"Your submission for selected date"}</small></div></div>
  </div>}
  {overtime&&<div className="workflow-summary-grid">
   <div className="workflow-summary"><div className="workflow-summary-icon"><Clock3 size={18}/></div><div><span>Total requests</span><strong>{filtered.length}</strong><small>All overtime submissions</small></div></div>
   <div className="workflow-summary"><div className="workflow-summary-icon amber"><CalendarDays size={18}/></div><div><span>Awaiting approval</span><strong>{pendingOvertime}</strong><small>Requires Admin review</small></div></div>
  </div>}
  {(leaveApproval||assignmentApproval)&&<div className="workflow-summary-grid"><div className="workflow-summary"><div className="workflow-summary-icon amber"><CalendarDays size={18}/></div><div><span>Awaiting review</span><strong>{leaveApproval?pendingLeave:filtered.length}</strong><small>{leaveApproval?"Leave applications pending approval":"Assignments awaiting approval"}</small></div></div></div>}

  {loading?<div className="workflow-loading">Loading records…</div>:planning?
   <div className="planning-board">
    {filtered.map((r,i)=><article className={`planning-card planning-tone-${i%6}`} key={r._id}>
      <div className="planning-card-top"><span className="planning-card-date">{dateOnly(r.workDate)}</span><button className="planning-card-menu" title="Planning record">•••</button></div>
      <h3>{r.task}</h3><div className="planning-time-track"><span/ ><span/><span/><span/></div>
      <div className="planning-time-row"><span><Clock3 size={13}/>{r.startTime}</span><span>{r.endTime}</span></div>
      <div className="planning-card-footer"><div className="planning-person"><div className="planning-avatar">{initials(r.employee?.name)}</div><div><strong>{r.employee?.name||"Employee"}</strong><small>{r.employee?.employeeCode||"Team member"}</small></div></div><span className="planning-department">{r.department?.name||"Department"}</span></div>
    </article>)}
    {!filtered.length&&<div className="workflow-empty"><CalendarDays size={26}/><strong>No daily plans found</strong><span>{isAdmin?"Choose another date or adjust the filters.":"Add your daily plan to see it here."}</span></div>}
   </div>
  :leaveApply||leaveApproval?
   <div className="workflow-card-grid">
    {filtered.map((r,i)=><article className={`request-card request-tone-${i%5}`} key={r._id}>
      <div className="request-card-top"><strong>LA-{String(r.applicationNo).padStart(4,"0")}</strong><Status value={(r.reviewerApprovals||[]).length ? (r.reviewerApprovals.some(a=>a.status==="REJECTED")?"REJECTED":r.reviewerApprovals.every(a=>a.status==="APPROVED")?"APPROVED":"PENDING") : (r.adminStatus==="APPROVED"?"APPROVED":r.adminStatus==="REJECTED"||r.partnerStatus==="REJECTED"?"REJECTED":"PENDING")}/></div>
      <h3>{r.employee?.name||"Employee"}</h3><p>{r.reason}</p>
      <div className="request-meta"><span><CalendarDays size={13}/>{dateOnly(r.leaveFrom)} – {dateOnly(r.leaveTo)}</span><span>{r.leaveType==="EARLY_GOING"?`Early going · ${r.earlyGoingTime}`:r.leaveType.replace("_"," ")}</span></div>
      <div className="leave-approval-list">
       <div className="leave-approval-heading"><strong>Approved By</strong><span>{(r.reviewerApprovals||[]).filter(a=>a.status==="APPROVED").length}/{(r.reviewerApprovals||[]).length} approved</span></div>
       {(r.reviewerApprovals||[]).length ? r.reviewerApprovals.map((approval,index)=>{
        const mine=String(approval.userId)===currentUserId;
        const pending=approval.status==="PENDING";
        return <div className="leave-reviewer-row" key={`${approval.userId}-${index}`}>
         <div className={`leave-reviewer-check ${approval.status==="APPROVED"?"approved":approval.status==="REJECTED"?"rejected":""}`}>
          {approval.status==="APPROVED"?<Check size={13}/>:approval.status==="REJECTED"?<X size={13}/>:<span/>}
         </div>
         <div className="leave-reviewer-info">
          <strong>{approval.name}</strong>
          <small>{approval.designation&&approval.designation!=="—"?`${approval.designation} · `:""}{approval.role==="ADMIN"?"Admin":approval.role==="PARTNER"?"Partner":"HR / Approver"}{mine?" · You":""}</small>
         </div>
         <Status value={approval.status}/>
        </div>;
       }) : <div className="leave-reviewer-row"><span>No reviewer list was recorded for this older application.</span></div>}
      </div>
      {leaveApproval&&reviewLeaveAllowed(r)&&<div className="request-actions"><input placeholder="Optional remarks" value={remarks[r._id]||""} onChange={e=>setRemarks({...remarks,[r._id]:e.target.value})}/><button className="approve-button" onClick={()=>review(r._id,"APPROVED","leave")}><Check size={14}/>Approve</button><button className="reject-button" onClick={()=>review(r._id,"REJECTED","leave")}><X size={14}/>Reject</button></div>}
    </article>)}
    {!filtered.length&&<div className="workflow-empty"><CalendarDays size={26}/><strong>No leave applications found</strong><span>{leaveApproval?"There are no applications waiting for your review.":"Your submitted applications will appear here."}</span></div>}
   </div>
  :overtime?
   <div className="workflow-card-grid">
    {filtered.map((r,i)=><article className={`request-card request-tone-${i%5}`} key={r._id}>
      <div className="request-card-top"><strong>OVERTIME REQUEST</strong><Status value={r.status}/></div>
      <h3>{r.employee?.name||"Employee"}</h3><p>{r.reason}</p>
      <div className="request-meta"><span><CalendarDays size={13}/>{dateOnly(r.workDate)}</span><span><Clock3 size={13}/>{r.fromTime} – {r.toTime}</span></div>
      {r.remarks&&<div className="request-review-note">Reviewer remarks: {r.remarks}</div>}
      {isAdmin&&r.status==="PENDING"&&<div className="request-actions"><input placeholder="Optional remarks" value={remarks[r._id]||""} onChange={e=>setRemarks({...remarks,[r._id]:e.target.value})}/><button className="approve-button" onClick={()=>review(r._id,"APPROVED","overtime")}><Check size={14}/>Approve</button><button className="reject-button" onClick={()=>review(r._id,"REJECTED","overtime")}><X size={14}/>Reject</button></div>}
    </article>)}
    {!filtered.length&&<div className="workflow-empty"><Clock3 size={26}/><strong>No overtime requests</strong><span>New overtime requests will appear here for approval.</span></div>}
   </div>
  :<div className="workflow-card-grid">
    {filtered.map(r=><article className="request-card" key={r._id}><div className="request-card-top"><strong>{r.referenceNo||"ASSIGNMENT"}</strong><Status value={r.approvalStatus}/></div><h3>{r.title}</h3><p>{r.description||r.remarks||"No additional details"}</p><div className="request-meta"><span>{r.client?.name||"No client"}</span><span>{dateOnly(r.transactionDate)}</span></div>{assignmentApproval&&<div className="request-actions"><input placeholder="Review remarks" value={remarks[r._id]||""} onChange={e=>setRemarks({...remarks,[r._id]:e.target.value})}/><button className="approve-button" onClick={()=>review(r._id,"APPROVED","assignment")}><Check size={14}/>Approve</button><button className="reject-button" onClick={()=>review(r._id,"REJECTED","assignment")}><X size={14}/>Reject</button></div>}</article>)}
    {!filtered.length&&<div className="workflow-empty"><BriefcaseBusiness size={26}/><strong>No records found</strong><span>Records will appear here when submitted.</span></div>}
  </div>}

  {modal&&createPortal(<div className="modal-backdrop permission-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="form-modal transaction-modal workflow-modal">
   <div className="modal-header"><div><div className="form-kicker">NEW REQUEST</div><h2>{planning?"Daily Planning Sheet":leaveApply?"Leave Application":"Overtime Application"}</h2><p>Enter the required details below.</p></div><button className="icon-button" onClick={()=>setModal(false)}><X size={18}/></button></div>
   <form noValidate onSubmitCapture={validateRequiredFields} onInput={clearFieldValidation} onChange={clearFieldValidation} onSubmit={submit}><div className="form-grid">
    {planning?<><div className="form-field"><label>Work date</label><input type="date" value={date} disabled/></div>{isAdmin&&<div className="form-field field-wide"><label>Submitting as</label><input value={user?.name||"Admin"} disabled/><small>This plan is submitted under your Admin account. You can choose any active department below.</small></div>}<div className="form-field"><label>Start time</label><input type="time" required value={form.startTime} onChange={e=>setForm({...form,startTime:e.target.value})}/></div><div className="form-field"><label>End time</label><input type="time" required value={form.endTime} onChange={e=>setForm({...form,endTime:e.target.value})}/></div><div className="form-field"><label>Department</label>{isAdmin?<select required value={form.department||""} onChange={e=>setForm({...form,department:e.target.value})}><option value="">Select department</option>{departments.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select>:<input value={myEmployee?.department?.name||"Department not assigned in Employee master"} disabled/>}</div><div className="form-field field-wide"><label>Task performed</label><textarea required rows="3" value={form.task} onChange={e=>setForm({...form,task:e.target.value})}/></div></>:
    leaveApply?<>{isAdmin&&<div className="form-field field-wide"><label>Employee</label><select value={form.employeeId} onChange={e=>setForm({...form,employeeId:e.target.value})}><option value="">Apply for my linked employee record</option>{employees.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select></div>}<div className="form-field"><label>Application date</label><input type="date" value={today()} disabled/></div><div className="form-field"><label>Employee name</label><input value={isAdmin&&form.employeeId?employees.find(x=>x._id===form.employeeId)?.name||"":myEmployee?.name||user?.name||""} disabled/></div><div className="form-field"><label>Designation</label><input value={(isAdmin&&form.employeeId?(employees.find(x=>x._id===form.employeeId)?.designation?.name||designations.find(d=>d._id===employees.find(x=>x._id===form.employeeId)?.designation)?.name):myEmployee?.designation?.name)||"Check Employee master"} disabled/></div><div className="form-field"><label>Leave type</label><select value={form.leaveType} onChange={e=>setForm({...form,leaveType:e.target.value})}><option value="FULL_DAY">Full day</option><option value="HALF_DAY">Half day</option><option value="EARLY_GOING">Early going</option></select></div>{form.leaveType==="EARLY_GOING"&&<div className="form-field"><label>Leaving time</label><input type="time" required value={form.earlyGoingTime||""} onChange={e=>setForm({...form,earlyGoingTime:e.target.value})}/></div>}<div className="form-field"><label>Leave from</label><input type="date" required value={form.leaveFrom} onChange={e=>setForm({...form,leaveFrom:e.target.value})}/></div><div className="form-field"><label>Leave to</label><input type="date" required min={form.leaveFrom} value={form.leaveTo} onChange={e=>setForm({...form,leaveTo:e.target.value})}/></div><div className="form-field"><label>Contact number</label><input required value={form.contactNo} onChange={e=>setForm({...form,contactNo:e.target.value})}/></div><div className="form-field field-wide"><label>Reason</label><textarea required rows="3" value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></div></>:
    <>{isAdmin&&<div className="form-field field-wide"><label>Employee</label><select value={form.employeeId} onChange={e=>setForm({...form,employeeId:e.target.value})}><option value="">Apply for my linked employee record</option>{employees.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select></div>}<div className="form-field"><label>Work date</label><input type="date" required value={form.workDate} onChange={e=>setForm({...form,workDate:e.target.value})}/></div><div className="form-field"><label>From time</label><input type="time" required value={form.fromTime} onChange={e=>setForm({...form,fromTime:e.target.value})}/></div><div className="form-field"><label>To time</label><input type="time" required value={form.toTime} onChange={e=>setForm({...form,toTime:e.target.value})}/></div><div className="form-field field-wide"><label>Reason for overtime</label><textarea required rows="3" value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} placeholder="Explain the work that requires overtime"/></div></>}
   </div>{error&&<div className="error-message">{error}</div>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving?"Submitting…":"Submit request"}</button></div></form>
  </div></div>,document.body)}
 </div>;
}

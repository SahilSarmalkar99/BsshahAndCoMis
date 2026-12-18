import { useEffect, useMemo, useState } from "react";
import LoadingSpinner from "../components/LoadingSpinner";
import React from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { Plus, Trash2, Search, RefreshCw, FileText, CheckCircle2, XCircle, CalendarDays, IndianRupee, Users, FolderOpen, ArrowUpRight, ArrowLeft } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { validateRequiredFields, clearFieldValidation } from "../utils/validateForm";
import PaginatedTable from "../components/PaginatedTable";
import NasPathActions from "../components/NasPathActions";

const nasFileUrl = (value) => { const path = String(value || "").replace(/\\/g, "/"); return path.startsWith("//") ? `file:${path}` : `file:///${path}`; };
const today=()=>new Date().toISOString().slice(0,10);
const money=n=>Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const blankLine=()=>({accountHead:"",amount:"",customer:"",narration:""});
const blankTravel=()=>({name:"",fromLocation:"",toLocation:"",purpose:"",mode:"",client:"",task:""});
const blank=()=>({transactionDate:today(),payToType:"EMPLOYEE",employee:"",thirdParty:"",assignment:"",voucherLines:[blankLine()],travelDetails:[blankTravel()],voucherProofPath:"",paymentMode:"CASH",chequeNo:"",bankName:"",transactionReference:"",paymentTransactionDate:"",remarks:""});
const dateLabel=v=>v?new Date(v).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—";
function Tag({value}){return <span className={`status-tag ${value==="APPROVED"?"active":value==="REJECTED"||value==="CANCELLED"?"inactive":""}`}><i/>{value||"PENDING"}</span>;}

export default function ExpenseVoucherPage(){
 const {moduleKey}=useParams(); const {user}=useAuth();
 const approval=moduleKey==="expense-voucher-approval";
 const [selectedVoucherFolder,setSelectedVoucherFolder]=useState(null);
  const [records,setRecords]=useState([]),[employees,setEmployees]=useState([]),[suppliers,setSuppliers]=useState([]),[heads,setHeads]=useState([]),[clients,setClients]=useState([]),[assignments,setAssignments]=useState([]);
 const [form,setForm]=useState(blank()),[expanded,setExpanded]=useState({}),[modal,setModal]=useState(false),[editing,setEditing]=useState(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[search,setSearch]=useState(""),[error,setError]=useState(""),[remarks,setRemarks]=useState({});const [createdFrom,setCreatedFrom]=useState(today()),[createdTo,setCreatedTo]=useState(today()),[allCreatedDates,setAllCreatedDates]=useState(false);
 const canRead=(key)=>user?.role==="ADMIN"||user?.permissions?.some(p=>p.module===key&&p.actions?.includes("read"));
 const canCreate=user?.role==="ADMIN"||user?.permissions?.some(p=>p.module==="expense-voucher"&&p.actions?.includes("create"));
 const canUpdate=user?.role==="ADMIN"||user?.permissions?.some(p=>p.module==="expense-voucher"&&p.actions?.includes("update"));
 const canApprove=user?.role==="ADMIN"||user?.permissions?.some(p=>p.module==="expense-voucher-approval"&&p.actions?.includes("update"));
 const load=async()=>{setLoading(true);setError("");try{const r=await api.get(`/transactions/${moduleKey}`,{params:{status:approval?"PENDING":"ALL",limit:200}});setRecords(r.data.data||[]);}catch(e){setError(e.response?.data?.message||"Unable to load expense vouchers.");}finally{setLoading(false);}};
 useEffect(()=>{load();},[moduleKey]);
 useEffect(()=>{let active=true;(async()=>{const tasks=[
 ["employees","/masters/employees",setEmployees],
 ["suppliers","/masters/suppliers",setSuppliers],
 ["expense-account-heads","/masters/expense-account-heads",setHeads],
 ["clients","/masters/clients",setClients]
 ];await Promise.all(tasks.map(async([key,url,setter])=>{if(!canRead(key))return;try{const r=await api.get(url,{params:{status:"ACTIVE",limit:300}});if(active)setter(r.data.data||[]);}catch{if(active)setter([]);}}));if(user?.role==="ADMIN"||user?.permissions?.some(p=>p.module==="assignment-registration"&&p.actions?.includes("read"))){try{const a=await api.get("/transactions/assignment-registration",{params:{status:"ALL",limit:300}});if(active)setAssignments((a.data.data||[]).filter(x=>!["CLOSED","CANCELLED"].includes(x.status)));}catch{if(active)setAssignments([]);}}})();return()=>{active=false;};},[user]);
 useEffect(()=>{if(!approval)return;const id=setInterval(async()=>{try{const r=await api.get(`/transactions/${moduleKey}`,{params:{status:"PENDING",limit:200}});setRecords(r.data.data||[]);}catch{}},5000);return()=>clearInterval(id);},[approval,moduleKey]);
 const isTravelHead=(headId)=>{const h=heads.find(x=>x._id===headId);return /conveyance|travel|travelling|transport/i.test(h?.name||"");};
 const travelLines=form.voucherLines.filter(l=>isTravelHead(l.accountHead));
 const nonTravelLines=form.voucherLines.filter(l=>l.accountHead&&!isTravelHead(l.accountHead));
 const lineHeadName=(headId)=>heads.find(x=>x._id===headId)?.name||"Expense";
 const detailLabel=(headId)=>{const n=lineHeadName(headId).toLowerCase();if(n.includes("staff welfare"))return "Welfare activity / purpose";if(n.includes("postage")||n.includes("telegram"))return "Courier / postage details";if(n.includes("printing")||n.includes("stationery"))return "Printing / stationery details";if(n.includes("office"))return "Office expense details";return "Expense details";};
 const total=useMemo(()=>form.voucherLines.reduce((s,l)=>s+Number(l.amount||0),0),[form.voucherLines]);
 const updateLine=(i,k,v)=>setForm(f=>({...f,voucherLines:f.voucherLines.map((l,n)=>n===i?{...l,[k]:v}:l)}));
 const openNew=()=>{setEditing(null);setForm(blank());setError("");setModal(true);};
 const openEdit=r=>{setEditing(r);setForm({transactionDate:r.transactionDate?new Date(r.transactionDate).toISOString().slice(0,10):today(),payToType:r.payToType||"EMPLOYEE",employee:r.employee?._id||"",thirdParty:r.thirdParty?._id||"",assignment:r.assignment?._id||r.assignment||"",voucherLines:(r.voucherLines||[]).map(l=>({accountHead:l.accountHead?._id||l.accountHead||"",amount:String(l.amount??""),customer:l.customer?._id||l.customer||"",narration:l.narration||""})),travelDetails:(r.travelDetails||[]).map(x=>({...x,client:x.client?._id||x.client||""})),voucherProofPath:r.voucherProofPath||"",paymentMode:r.paymentMode||"CASH",chequeNo:r.chequeNo||"",bankName:r.bankName||"",transactionReference:r.transactionReference||"",paymentTransactionDate:r.paymentTransactionDate?new Date(r.paymentTransactionDate).toISOString().slice(0,10):"",remarks:r.remarks||""});setError("");setModal(true);};
 const save=async e=>{e.preventDefault();setSaving(true);setError("");try{const payload={...form,title:"Expense Voucher",totalAmount:total,amount:total,assignment:form.assignment||null,employee:form.payToType==="EMPLOYEE"?(form.employee||null):null,thirdParty:form.payToType==="THIRD_PARTY"?(form.thirdParty||null):null,voucherLines:form.voucherLines.map(l=>({...l,amount:Number(l.amount||0),accountHead:l.accountHead||null,customer:l.customer||null})),
travelDetails:form.travelDetails.map(x=>({...x,client:x.client||null})).filter(x=>Object.values(x).some(v=>String(v||"").trim())),
voucherProofPath:form.voucherProofPath.trim()};if(editing)await api.patch(`/transactions/expense-voucher/${editing._id}`,payload);else await api.post("/transactions/expense-voucher",payload);setModal(false);await load();}catch(e){setError(e.response?.data?.message||"Unable to save voucher.");}finally{setSaving(false);}};
 const review=async(r,decision)=>{try{await api.patch(`/transactions/expense-voucher-approval/${r._id}/review-expense-voucher`,{decision,remarks:remarks[r._id]||""});await load();}catch(e){setError(e.response?.data?.message||"Unable to review voucher.");}};
 const filtered=records.filter(r=>{
  const created=String(r.createdAt||r.updatedAt||r.transactionDate||"").slice(0,10);
  const inDate=allCreatedDates||(created&&created>=createdFrom&&created<=createdTo);
  return inDate&&JSON.stringify(r).toLowerCase().includes(search.toLowerCase());
 });
 const voucherFolders=useMemo(()=>{const groups=new Map();filtered.forEach(r=>{const id=String(r.assignment?._id||r.assignment||"unassigned");const key=id;const current=groups.get(key)||{id,assignment:r.assignment&&typeof r.assignment==="object"?r.assignment:null,vouchers:[],total:0};current.vouchers.push(r);current.total+=Number(r.totalAmount??r.amount??0);groups.set(key,current);});return [...groups.values()].sort((a,b)=>String(a.assignment?.referenceNo||"").localeCompare(String(b.assignment?.referenceNo||"")));},[filtered]);
 const selectedVoucherGroup=voucherFolders.find(g=>g.id===selectedVoucherFolder);
 const visibleVouchers=selectedVoucherGroup?.vouchers||[];
 return <div className="page-enter expense-voucher-page">
  <div className="page-heading"><div><div className="eyebrow dark"><span/> TRANSACTIONS / FINANCE</div><h1>{approval?"Expense Voucher Approval":"Expense Voucher"}</h1><p>{approval?"Review submitted expense vouchers, verify supporting line details and approve or reject payments.":"Create and maintain employee and third-party expense vouchers with account-wise line items."}</p></div>{!approval&&canCreate&&<button className="primary-button" onClick={openNew}><Plus size={17}/> New voucher</button>}</div>
  <div className="workflow-toolbar"><div className="search-box"><Search size={16}/><input placeholder="Search voucher number, employee, account head…" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="workflow-filters"><span className="count-label">{filtered.length} RECORDS</span><button className="secondary-button" onClick={load}><RefreshCw size={15}/> Refresh</button></div></div>
  <div className="billing-created-date-filter">
   <div><b>{approval?"Voucher submissions":"Generated vouchers"}</b><span>{allCreatedDates?"All creation dates":createdFrom===createdTo?`Created on ${dateLabel(createdFrom)}`:`Created ${dateLabel(createdFrom)} – ${dateLabel(createdTo)}`}</span></div>
   <label>From date<input type="date" value={createdFrom} disabled={allCreatedDates} onChange={e=>{setCreatedFrom(e.target.value);setAllCreatedDates(false);}}/></label>
   <label>To date<input type="date" value={createdTo} disabled={allCreatedDates} onChange={e=>{setCreatedTo(e.target.value);setAllCreatedDates(false);}}/></label>
   <button className="secondary-button" onClick={()=>{setCreatedFrom(today());setCreatedTo(today());setAllCreatedDates(false);}}>Today</button>
   <button className="secondary-button" onClick={()=>setAllCreatedDates(true)}>All dates</button>
  </div>
  {error&&!modal&&<div className="error-message">{error}</div>}
  <div className="expense-summary">
   <div><span>{approval?"Pending vouchers":"Total vouchers"}</span><strong>{filtered.length}</strong></div>
   <div><span>{approval?"Pending amount":"Total recorded amount"}</span><strong>₹{money(filtered.reduce((sum,r)=>sum+Number(r.totalAmount??r.amount??0),0))}</strong></div>
   <div><span>Payment mode</span><strong>{filtered.filter(r=>r.paymentMode==="CASH").length} Cash · {filtered.filter(r=>r.paymentMode==="CHEQUE").length} Cheque · {filtered.filter(r=>["NET_BANKING","NEFT"].includes(r.paymentMode)).length} Bank transfer</strong></div>
  </div>
  {!approval&&!loading&&<>{selectedVoucherFolder?<div className="expense-folder-detail-head"><button className="secondary-button" onClick={()=>setSelectedVoucherFolder(null)}><ArrowLeft size={15}/> All voucher folders</button><div><span>EXPENSE VOUCHER FOLDER</span><h2>{selectedVoucherGroup?.assignment?.referenceNo||"Unassigned vouchers"}</h2><p>{selectedVoucherGroup?.assignment?.title||selectedVoucherGroup?.assignment?.assignmentType||"Expense vouchers"} · {visibleVouchers.length} vouchers · ₹{money(selectedVoucherGroup?.total||0)}</p></div></div>:<div className="expense-folder-grid">{voucherFolders.map((g,i)=><button type="button" className="expense-folder-card" key={g.id} onClick={()=>setSelectedVoucherFolder(g.id)}><div className="expense-folder-art"><div className="expense-folder-paper expense-paper-back"><FileText size={19}/></div><div className="expense-folder-paper expense-paper-front"><IndianRupee size={17}/></div><div className="expense-folder-front"><div><span>EXPENSE FILE</span><strong>{g.assignment?.referenceNo||"UNASSIGNED"}</strong></div><span className="expense-folder-open">OPEN VOUCHERS <ArrowUpRight size={13}/></span></div></div><div className="expense-folder-copy"><strong>{g.assignment?.title||g.assignment?.assignmentType||g.assignment?.referenceNo||"Unassigned expenses"}</strong><p>{g.assignment?.client?.name||"Employee / third-party expenses"}</p><div><span>{g.vouchers.length} {g.vouchers.length===1?"voucher":"vouchers"}</span><b>₹{money(g.total)}</b></div></div></button>)}{!voucherFolders.length&&<div className="workflow-empty">No expense vouchers found for the selected dates.</div>}</div>}</>}
  {loading?<div className="workflow-empty"><LoadingSpinner size="lg" label="Loading expense vouchers…" /></div>:!filtered.length?
   (approval?<div className="workflow-empty"><FileText size={28}/><strong>No pending expense vouchers found</strong><span>New vouchers awaiting approval will appear here.</span></div>:null):
   (approval||selectedVoucherFolder)&&<div className="expense-voucher-table-wrap">
    <PaginatedTable className="expense-voucher-table">
     <thead><tr><th>Voucher No.</th><th>Employee / Payee</th><th>Date</th><th>Mode</th><th>Assignment</th><th>Account Head</th><th>Customer</th><th>Amount</th><th>Status</th>{approval&&<th>Review Remarks</th>}<th>Actions</th></tr></thead>
     <tbody>
      {(approval?filtered:visibleVouchers).map(r=><React.Fragment key={r._id}>
       <tr>
        <td><strong>{r.referenceNo||"—"}</strong></td>
        <td><span className="expense-employee-cell"><i>{(r.payToType==="THIRD_PARTY"?(r.thirdParty?.name||"T"):(r.employee?.name||"E")).slice(0,1).toUpperCase()}</i>{r.payToType==="THIRD_PARTY"?(r.thirdParty?.name||"Third party"):(r.employee?.name||"Employee")}</span></td>
        <td>{dateLabel(r.transactionDate)}</td>
        <td>{r.paymentMode||"CASH"}</td>
        <td>{r.assignment?.referenceNo||"—"}</td>
        <td>{(r.voucherLines||[]).map(l=>l.accountHead?.name||"—").join(", ")||"—"}</td>
        <td>{[...new Set((r.voucherLines||[]).map(l=>l.customer?.name).filter(Boolean))].join(", ")||"—"}</td>
        <td className="expense-amount-cell">₹{money(r.totalAmount??r.amount)}</td>
        <td><Tag value={r.status}/></td>
        {approval&&<td><input className="expense-review-inline" placeholder="Review remarks…" value={remarks[r._id]||""} onChange={ev=>setRemarks(v=>({...v,[r._id]:ev.target.value}))}/></td>}
        <td><div className="expense-table-actions">
         {approval&&canApprove?<><button className="approve-button" onClick={()=>review(r,"APPROVED")}><CheckCircle2 size={14}/>Approve</button><button className="reject-button" onClick={()=>review(r,"REJECTED")}><XCircle size={14}/>Reject</button></>:!approval&&canUpdate?<button className="expense-icon-action" title="Edit voucher" onClick={()=>openEdit(r)}>✎</button>:null}
         <button className="expense-details-toggle" title="View voucher details" onClick={()=>setExpanded(v=>({...v,[r._id]:!v[r._id]}))}>{expanded[r._id]?"Hide details":"View details"}</button>
        </div></td>
       </tr>
       {expanded[r._id]&&<tr className="expense-expanded-row"><td colSpan={approval?11:10}>
        <div className="expense-detail-panel">
         <div className="expense-detail-header"><div><span className="expense-detail-kicker">VOUCHER RECORD</span><h3>Voucher details</h3><p>{r.referenceNo||"Expense voucher"} · {dateLabel(r.transactionDate)}</p></div><div className="expense-detail-total"><span>Total amount</span><strong>₹{money(r.totalAmount??r.amount)}</strong></div></div>
         <div className="expense-detail-summary">
          <div><span>Payee</span><strong>{r.payToType==="THIRD_PARTY"?(r.thirdParty?.name||"Third party"):(r.employee?.name||"Employee")}</strong></div>
          <div><span>Payment mode</span><strong>{r.paymentMode||"CASH"}</strong></div>
          <div><span>Assignment</span><strong>{r.assignment?.referenceNo||"Not linked"}</strong></div>
          <div><span>Status</span><strong>{r.status||"—"}</strong></div>
         </div>
         <section className="expense-proof-panel">
          <div className="expense-proof-panel-head"><div><strong>Supporting document</strong><span>NAS proof path for audit verification</span></div><span className={r.voucherProofPath?"expense-proof-status":"expense-proof-missing"}>{r.voucherProofPath?"PROOF PATH ADDED":"NO PROOF PATH"}</span></div>
          {r.voucherProofPath?<NasPathActions path={r.voucherProofPath} />:<p className="expense-proof-empty">No voucher proof path was saved for this expense.</p>}
         </section>
         {!!(r.travelDetails||[]).length&&<section className="expense-detail-section"><div className="expense-detail-section-title"><div><h4>Travel details</h4><p>{r.travelDetails.length} journey record{r.travelDetails.length===1?"":"s"}</p></div></div>
          <div className="expense-detail-table-wrap"><table className="expense-detail-table"><thead><tr><th>Traveller</th><th>Route</th><th>Purpose</th><th>Mode</th><th>Client</th><th>Task</th></tr></thead><tbody>{r.travelDetails.map((x,i)=><tr key={i}><td>{x.name||"—"}</td><td><span>{x.fromLocation||"—"}</span><span className="expense-route-arrow">→</span><span>{x.toLocation||"—"}</span></td><td>{x.purpose||"—"}</td><td>{x.mode||"—"}</td><td>{x.client?.name||"—"}</td><td>{x.task||"—"}</td></tr>)}</tbody></table></div>
         </section>}
         <section className="expense-detail-section"><div className="expense-detail-section-title"><div><h4>Expense breakdown</h4><p>{(r.voucherLines||[]).length} line item{(r.voucherLines||[]).length===1?"":"s"}</p></div></div>
          <div className="expense-detail-table-wrap"><table className="expense-detail-table expense-breakdown-table"><thead><tr><th>Account head</th><th>Customer</th><th>Narration</th><th className="numeric">Amount</th></tr></thead><tbody>{(r.voucherLines||[]).map((line,i)=><tr key={line._id||i}><td>{line.accountHead?.name||"—"}</td><td>{line.customer?.name||"—"}</td><td>{line.narration||"—"}</td><td className="numeric">₹{money(line.amount)}</td></tr>)}</tbody><tfoot><tr><td colSpan="3">Total</td><td className="numeric">₹{money(r.totalAmount??r.amount)}</td></tr></tfoot></table></div>
         </section>
         {r.remarks&&<div className="expense-detail-remarks"><strong>Remarks</strong><p>{r.remarks}</p></div>}
        </div>
       </td></tr>}
      </React.Fragment>)}
     </tbody>
    </PaginatedTable>

   </div>}
  {modal&&createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="form-modal expense-voucher-modal">
   <div className="modal-header"><div><div className="form-kicker">{editing?"UPDATE VOUCHER":"NEW EXPENSE VOUCHER"}</div><h2>{editing?"Edit":"Create"} Expense Voucher</h2><p>Enter the payee, expense lines and payment details.</p></div><button className="icon-button" onClick={()=>setModal(false)}>×</button></div>
   <form noValidate onSubmitCapture={validateRequiredFields} onInput={clearFieldValidation} onChange={clearFieldValidation} onSubmit={save}><div className="expense-form-grid">
    <div className="form-field"><label>Voucher Date *</label><input required type="date" value={form.transactionDate} onChange={e=>setForm({...form,transactionDate:e.target.value})}/></div>
    <div className="form-field"><label>Pay To *</label><div className="expense-radio"><label><input type="radio" checked={form.payToType==="EMPLOYEE"} onChange={()=>setForm({...form,payToType:"EMPLOYEE",thirdParty:""})}/> Employee</label><label><input type="radio" checked={form.payToType==="THIRD_PARTY"} onChange={()=>setForm({...form,payToType:"THIRD_PARTY",employee:""})}/> Third Party</label></div></div>
    <div className="form-field"><label>Related Assignment (for client billing)</label><select value={form.assignment||""} onChange={e=>setForm({...form,assignment:e.target.value})}><option value="">Not linked to assignment</option>{assignments.map(a=><option key={a._id} value={a._id}>{a.referenceNo} · {a.title}</option>)}</select></div>
    {form.payToType==="EMPLOYEE"?<div className="form-field"><label>Employee *</label>{user?.role==="EMPLOYEE"?<input readOnly value={user?.name||"Logged-in employee"} />:<select required value={form.employee} onChange={e=>setForm({...form,employee:e.target.value})}><option value="">Select employee</option>{employees.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select>}</div>:<div className="form-field"><label>Third Party *</label><select required value={form.thirdParty} onChange={e=>setForm({...form,thirdParty:e.target.value})}><option value="">Select supplier / third party</option>{suppliers.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select></div>}
   </div>
   <div className="expense-lines-heading"><div><h3>Expense line details</h3><p>Add one or more account-wise expense entries.</p></div><button type="button" className="secondary-button" onClick={()=>setForm(f=>({...f,voucherLines:[...f.voucherLines,blankLine()]}))}><Plus size={15}/> Add line</button></div>
   <div className="expense-edit-lines">{form.voucherLines.map((l,i)=><div className="expense-edit-row" key={i}><div className="form-field"><label>Account Head *</label><select required value={l.accountHead} onChange={e=>updateLine(i,"accountHead",e.target.value)}><option value="">Select account head</option>{heads.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}</select></div><div className="form-field"><label>Amount *</label><input required type="number" min="0.01" step="0.01" value={l.amount} onChange={e=>updateLine(i,"amount",e.target.value)}/></div><div className="form-field"><label>Customer</label><select value={l.customer} onChange={e=>updateLine(i,"customer",e.target.value)}><option value="">Select customer</option>{clients.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></div><div className="form-field"><label>Narration</label><input value={l.narration} onChange={e=>updateLine(i,"narration",e.target.value)} placeholder="Purpose / details"/></div>{l.accountHead&&!isTravelHead(l.accountHead)&&<div className="form-field expense-line-extra"><label>{detailLabel(l.accountHead)}</label><input value={l.details||""} onChange={e=>updateLine(i,"details",e.target.value)} placeholder={detailLabel(l.accountHead)}/></div>}<button type="button" className="icon-button expense-remove-line" disabled={form.voucherLines.length===1} onClick={()=>setForm(f=>({...f,voucherLines:f.voucherLines.filter((_,n)=>n!==i)}))} title="Remove line"><Trash2 size={17}/></button></div>)}</div>
   {travelLines.length>0&&<><div className="expense-lines-heading expense-travel-heading"><div><h3>Travel & task details</h3><p>Capture who travelled, the route, purpose and related client/task for verification and billing.</p></div><button type="button" className="secondary-button" onClick={()=>setForm(f=>({...f,travelDetails:[...f.travelDetails,blankTravel()]}))}><Plus size={15}/> Add travel row</button></div>
   <div className="expense-travel-list">{form.travelDetails.map((x,i)=><section className="expense-travel-card" key={`travel-${i}`}>
    <div className="expense-travel-card-head"><div><span className="expense-travel-index">TRAVEL {String(i+1).padStart(2,"0")}</span><strong>Journey details</strong></div><button type="button" className="expense-remove-travel" disabled={form.travelDetails.length===1} onClick={()=>setForm(f=>({...f,travelDetails:f.travelDetails.filter((_,n)=>n!==i)}))} title="Remove travel row"><Trash2 size={15}/> Remove</button></div>
    <div className="expense-travel-grid">
     <div className="form-field"><label>Traveller name</label><input value={x.name} onChange={e=>setForm(f=>({...f,travelDetails:f.travelDetails.map((v,n)=>n===i?{...v,name:e.target.value}:v)}))} placeholder="Enter traveller name"/></div>
     <div className="form-field"><label>From</label><input value={x.fromLocation} onChange={e=>setForm(f=>({...f,travelDetails:f.travelDetails.map((v,n)=>n===i?{...v,fromLocation:e.target.value}:v)}))} placeholder="Starting location"/></div>
     <div className="form-field"><label>To</label><input value={x.toLocation} onChange={e=>setForm(f=>({...f,travelDetails:f.travelDetails.map((v,n)=>n===i?{...v,toLocation:e.target.value}:v)}))} placeholder="Destination"/></div>
     <div className="form-field expense-travel-purpose"><label>Purpose</label><input value={x.purpose} onChange={e=>setForm(f=>({...f,travelDetails:f.travelDetails.map((v,n)=>n===i?{...v,purpose:e.target.value}:v)}))} placeholder="Reason for travel / work performed"/></div>
     <div className="form-field"><label>Mode of travel</label><select value={x.mode} onChange={e=>setForm(f=>({...f,travelDetails:f.travelDetails.map((v,n)=>n===i?{...v,mode:e.target.value}:v)}))}><option value="">Select mode</option>{["Train","Cab / Taxi","Bus","Flight","Auto","Personal Vehicle","Other"].map(mode=><option key={mode} value={mode}>{mode}</option>)}</select></div>
     <div className="form-field"><label>Client</label><select value={x.client} onChange={e=>setForm(f=>({...f,travelDetails:f.travelDetails.map((v,n)=>n===i?{...v,client:e.target.value}:v)}))}><option value="">Select client</option>{clients.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></div>
     <div className="form-field expense-travel-task"><label>Task / Assignment</label><input value={x.task} onChange={e=>setForm(f=>({...f,travelDetails:f.travelDetails.map((v,n)=>n===i?{...v,task:e.target.value}:v)}))} placeholder="Enter assignment or task"/></div>
    </div>
   </section>)}</div></>}
   <div className="form-field"><label>Voucher proof path (NAS)</label><input value={form.voucherProofPath} onChange={e=>setForm({...form,voucherProofPath:e.target.value})} placeholder="\\\\NAS\\Finance\\Vouchers\\voucher-proof.pdf"/><small>Enter the shared NAS path where the voucher scan / receipt is stored. Admins can open the path from the voucher record.</small></div>
   <div className="expense-form-bottom"><div className="form-field"><label>Payment Mode *</label><div className="expense-radio">
    {["CASH","CHEQUE","NET_BANKING","NEFT"].map(mode=><label key={mode}><input type="radio" checked={form.paymentMode===mode} onChange={()=>setForm(f=>({...f,paymentMode:mode,chequeNo:mode==="CHEQUE"?f.chequeNo:""}))}/> {mode==="NET_BANKING"?"Net Banking":mode==="NEFT"?"NEFT":mode==="CHEQUE"?"Cheque":"Cash"}</label>)}
   </div></div>
   {form.paymentMode==="CHEQUE"&&<div className="form-field"><label>Cheque No. *</label><input required value={form.chequeNo} onChange={e=>setForm({...form,chequeNo:e.target.value})}/></div>}
   {["NET_BANKING","NEFT"].includes(form.paymentMode)&&<>
    <div className="form-field"><label>Bank Name *</label><input required value={form.bankName} onChange={e=>setForm({...form,bankName:e.target.value})} placeholder="Enter bank name"/></div>
    <div className="form-field"><label>Transaction / UTR Reference *</label><input required value={form.transactionReference} onChange={e=>setForm({...form,transactionReference:e.target.value})} placeholder="Enter transaction reference / UTR"/></div>
    <div className="form-field"><label>Transaction Date</label><input type="date" value={form.paymentTransactionDate} onChange={e=>setForm({...form,paymentTransactionDate:e.target.value})}/></div>
   </>}
   <div className="expense-total-box"><span>Total</span><strong>₹{money(total)}</strong></div></div>
   <div className="form-field"><label>Remarks</label><textarea rows="2" value={form.remarks} onChange={e=>setForm({...form,remarks:e.target.value})}/></div>
   {error&&<div className="error-message">{error}</div>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button" disabled={saving||total<=0}>{saving?<LoadingSpinner inline size="sm" label="Saving…"/>:"Save voucher"}</button></div></form>
  </div></div>,document.body)}
 </div>;
}

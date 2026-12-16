import { useEffect, useMemo, useState } from "react";
import LoadingSpinner from "../components/LoadingSpinner";
import React from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { Plus, Trash2, Search, RefreshCw, FileText, CheckCircle2, XCircle, CalendarDays, IndianRupee, Users } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { validateRequiredFields, clearFieldValidation } from "../utils/validateForm";
import PaginatedTable from "../components/PaginatedTable";

const today=()=>new Date().toISOString().slice(0,10);
const money=n=>Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const blankLine=()=>({accountHead:"",amount:"",customer:"",narration:""});
const blank=()=>({transactionDate:today(),payToType:"EMPLOYEE",employee:"",thirdParty:"",assignment:"",voucherLines:[blankLine()],paymentMode:"CASH",chequeNo:"",remarks:""});
const dateLabel=v=>v?new Date(v).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—";
function Tag({value}){return <span className={`status-tag ${value==="APPROVED"?"active":value==="REJECTED"||value==="CANCELLED"?"inactive":""}`}><i/>{value||"PENDING"}</span>;}

export default function ExpenseVoucherPage(){
 const {moduleKey}=useParams(); const {user}=useAuth();
 const approval=moduleKey==="expense-voucher-approval";
 const [records,setRecords]=useState([]),[employees,setEmployees]=useState([]),[suppliers,setSuppliers]=useState([]),[heads,setHeads]=useState([]),[clients,setClients]=useState([]),[assignments,setAssignments]=useState([]);
 const [form,setForm]=useState(blank()),[expanded,setExpanded]=useState({}),[modal,setModal]=useState(false),[editing,setEditing]=useState(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[search,setSearch]=useState(""),[error,setError]=useState(""),[remarks,setRemarks]=useState({});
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
 const total=useMemo(()=>form.voucherLines.reduce((s,l)=>s+Number(l.amount||0),0),[form.voucherLines]);
 const updateLine=(i,k,v)=>setForm(f=>({...f,voucherLines:f.voucherLines.map((l,n)=>n===i?{...l,[k]:v}:l)}));
 const openNew=()=>{setEditing(null);setForm(blank());setError("");setModal(true);};
 const openEdit=r=>{setEditing(r);setForm({transactionDate:r.transactionDate?new Date(r.transactionDate).toISOString().slice(0,10):today(),payToType:r.payToType||"EMPLOYEE",employee:r.employee?._id||"",thirdParty:r.thirdParty?._id||"",assignment:r.assignment?._id||r.assignment||"",voucherLines:(r.voucherLines||[]).map(l=>({accountHead:l.accountHead?._id||l.accountHead||"",amount:String(l.amount??""),customer:l.customer?._id||l.customer||"",narration:l.narration||""})),paymentMode:r.paymentMode||"CASH",chequeNo:r.chequeNo||"",remarks:r.remarks||""});setError("");setModal(true);};
 const save=async e=>{e.preventDefault();setSaving(true);setError("");try{const payload={...form,title:"Expense Voucher",totalAmount:total,amount:total,assignment:form.assignment||null,employee:form.payToType==="EMPLOYEE"?(form.employee||null):null,thirdParty:form.payToType==="THIRD_PARTY"?(form.thirdParty||null):null,voucherLines:form.voucherLines.map(l=>({...l,amount:Number(l.amount||0),accountHead:l.accountHead||null,customer:l.customer||null}))};if(editing)await api.patch(`/transactions/expense-voucher/${editing._id}`,payload);else await api.post("/transactions/expense-voucher",payload);setModal(false);await load();}catch(e){setError(e.response?.data?.message||"Unable to save voucher.");}finally{setSaving(false);}};
 const review=async(r,decision)=>{try{await api.patch(`/transactions/expense-voucher-approval/${r._id}/review-expense-voucher`,{decision,remarks:remarks[r._id]||""});await load();}catch(e){setError(e.response?.data?.message||"Unable to review voucher.");}};
 const filtered=records.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase()));
 return <div className="page-enter expense-voucher-page">
  <div className="page-heading"><div><div className="eyebrow dark"><span/> TRANSACTIONS / FINANCE</div><h1>{approval?"Expense Voucher Approval":"Expense Voucher"}</h1><p>{approval?"Review submitted expense vouchers, verify supporting line details and approve or reject payments.":"Create and maintain employee and third-party expense vouchers with account-wise line items."}</p></div>{!approval&&canCreate&&<button className="primary-button" onClick={openNew}><Plus size={17}/> New voucher</button>}</div>
  <div className="workflow-toolbar"><div className="search-box"><Search size={16}/><input placeholder="Search voucher number, employee, account head…" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="workflow-filters"><span className="count-label">{filtered.length} RECORDS</span><button className="secondary-button" onClick={load}><RefreshCw size={15}/> Refresh</button></div></div>
  {error&&!modal&&<div className="error-message">{error}</div>}
  <div className="expense-summary">
   <div><span>{approval?"Pending vouchers":"Total vouchers"}</span><strong>{filtered.length}</strong></div>
   <div><span>{approval?"Pending amount":"Total recorded amount"}</span><strong>₹{money(filtered.reduce((sum,r)=>sum+Number(r.totalAmount??r.amount??0),0))}</strong></div>
   <div><span>Payment mode</span><strong>{filtered.filter(r=>r.paymentMode==="CHEQUE").length} Cheque · {filtered.filter(r=>r.paymentMode!=="CHEQUE").length} Cash</strong></div>
  </div>
  {loading?<div className="workflow-empty"><LoadingSpinner size="lg" label="Loading expense vouchers…" /></div>:!filtered.length?
   <div className="workflow-empty"><FileText size={28}/><strong>No {approval?"pending ":""}expense vouchers found</strong><span>{approval?"New vouchers awaiting approval will appear here.":"Create your first expense voucher to get started."}</span></div>:
   <div className="expense-voucher-table-wrap">
    <PaginatedTable className="expense-voucher-table">
     <thead><tr><th>Voucher No.</th><th>Employee / Payee</th><th>Date</th><th>Mode</th><th>Assignment</th><th>Account Head</th><th>Customer</th><th>Amount</th><th>Status</th>{approval&&<th>Review Remarks</th>}<th>Actions</th></tr></thead>
     <tbody>
      {filtered.map(r=><React.Fragment key={r._id}>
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
         <button className="expense-icon-action" title="View line details" onClick={()=>setExpanded(v=>({...v,[r._id]:!v[r._id]}))}>◉</button>
        </div></td>
       </tr>
       {expanded[r._id]&&<tr className="expense-expanded-row"><td colSpan={approval?11:10}>
        <div className="expense-expanded-content"><strong>Voucher line details · {r.referenceNo}</strong>
         <div className="expense-lines-table"><PaginatedTable><thead><tr><th>Account Head</th><th>Amount</th><th>Customer</th><th>Narration</th></tr></thead><tbody>
          {(r.voucherLines||[]).map((line,i)=><tr key={line._id||i}><td>{line.accountHead?.name||"—"}</td><td>₹{money(line.amount)}</td><td>{line.customer?.name||"—"}</td><td>{line.narration||"—"}</td></tr>)}
         </tbody></PaginatedTable></div>
         {r.remarks&&<p>{r.remarks}</p>}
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
   <div className="expense-edit-lines">{form.voucherLines.map((l,i)=><div className="expense-edit-row" key={i}><div className="form-field"><label>Account Head *</label><select required value={l.accountHead} onChange={e=>updateLine(i,"accountHead",e.target.value)}><option value="">Select account head</option>{heads.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}</select></div><div className="form-field"><label>Amount *</label><input required type="number" min="0.01" step="0.01" value={l.amount} onChange={e=>updateLine(i,"amount",e.target.value)}/></div><div className="form-field"><label>Customer</label><select value={l.customer} onChange={e=>updateLine(i,"customer",e.target.value)}><option value="">Select customer</option>{clients.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></div><div className="form-field"><label>Narration</label><input value={l.narration} onChange={e=>updateLine(i,"narration",e.target.value)} placeholder="Purpose / details"/></div><button type="button" className="icon-button expense-remove-line" disabled={form.voucherLines.length===1} onClick={()=>setForm(f=>({...f,voucherLines:f.voucherLines.filter((_,n)=>n!==i)}))} title="Remove line"><Trash2 size={17}/></button></div>)}</div>
   <div className="expense-form-bottom"><div className="form-field"><label>Payment Mode</label><div className="expense-radio"><label><input type="radio" checked={form.paymentMode==="CASH"} onChange={()=>setForm({...form,paymentMode:"CASH",chequeNo:""})}/> Cash</label><label><input type="radio" checked={form.paymentMode==="CHEQUE"} onChange={()=>setForm({...form,paymentMode:"CHEQUE"})}/> Cheque</label></div></div>{form.paymentMode==="CHEQUE"&&<div className="form-field"><label>Cheque No. *</label><input required value={form.chequeNo} onChange={e=>setForm({...form,chequeNo:e.target.value})}/></div>}<div className="expense-total-box"><span>Total</span><strong>₹{money(total)}</strong></div></div>
   <div className="form-field"><label>Remarks</label><textarea rows="2" value={form.remarks} onChange={e=>setForm({...form,remarks:e.target.value})}/></div>
   {error&&<div className="error-message">{error}</div>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button" disabled={saving||total<=0}>{saving?<LoadingSpinner inline size="sm" label="Saving…"/>:"Save voucher"}</button></div></form>
  </div></div>,document.body)}
 </div>;
}

import { useEffect, useMemo, useState } from "react";
import LoadingSpinner from "../components/LoadingSpinner";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { Plus, Search, Pencil, X, RefreshCw, FileText } from "lucide-react";
import api from "../services/api";
import { TRANSACTION_MODULES, can } from "../utils/modules";
import { useAuth } from "../context/AuthContext";
import { validateRequiredFields, clearFieldValidation } from "../utils/validateForm";
import PaginatedTable from "../components/PaginatedTable";

const blank = () => ({ referenceNo: "", title: "", transactionDate: new Date().toISOString().slice(0,10), client: "", employee: "", fromDate: "", toDate: "", amount: "0", description: "", remarks: "", status: "DRAFT" });
const dateValue = (value) => value ? new Date(value).toISOString().slice(0,10) : "";

export default function TransactionsPage() {
  const { moduleKey } = useParams();
  const { user } = useAuth();
  const module = TRANSACTION_MODULES.find((item) => item.key === moduleKey);
  const [records,setRecords] = useState([]);
  const [clients,setClients] = useState([]);
  const [employees,setEmployees] = useState([]);
  const [loading,setLoading] = useState(true);
  const [search,setSearch] = useState("");
  const [modal,setModal] = useState(false);
  const [editing,setEditing] = useState(null);
  const [form,setForm] = useState(blank());
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const allowed = (action) => can(user,moduleKey,action);

  const load = async () => {
    setLoading(true); setError("");
    try {
      const {data} = await api.get(`/transactions/${moduleKey}`,{params:{search,status:"ALL",limit:200}});
      setRecords(data.data || []);
    } catch (e) { setError(e.response?.data?.message || "Unable to load transactions."); }
    finally { setLoading(false); }
  };
  useEffect(() => { if(module) load(); }, [moduleKey]);
  useEffect(() => { const timer=setTimeout(()=>{if(module)load();},300); return ()=>clearTimeout(timer); },[search,moduleKey]);
  useEffect(() => {
    if (!modal) return;
    const previous=document.body.style.overflow; document.body.style.overflow="hidden";
    return ()=>{document.body.style.overflow=previous;};
  },[modal]);
  useEffect(() => {
    let active=true;
    const requests=[];
    if (can(user,"clients","read")) {
      requests.push(api.get("/masters/clients",{params:{status:"ACTIVE",limit:200}})
        .then(({data})=>{if(active)setClients(data.data||[]);})
        .catch(()=>{if(active)setClients([]);}));
    }
    // Employee master is Admin-only unless an explicit read permission is granted.
    // A regular employee should never call this endpoint just to populate a form.
    if (user?.role==="ADMIN" || can(user,"employees","read")) {
      requests.push(api.get("/masters/employees",{params:{status:"ACTIVE",limit:200}})
        .then(({data})=>{if(active)setEmployees(data.data||[]);})
        .catch(()=>{if(active)setEmployees([]);}));
    }
    return ()=>{active=false;};
  },[user]);

  const openCreate=()=>{setEditing(null);setForm(blank());setError("");setModal(true);};
  const openEdit=(record)=>{setEditing(record);setForm({...blank(),...record,transactionDate:dateValue(record.transactionDate),fromDate:dateValue(record.fromDate),toDate:dateValue(record.toDate),client:record.client?._id||"",employee:record.employee?._id||"",amount:String(record.amount??0)});setError("");setModal(true);};
  const save=async(e)=>{e.preventDefault();setSaving(true);setError("");const payload={...form,amount:Number(form.amount||0),client:form.client||null,employee:form.employee||null,fromDate:form.fromDate||null,toDate:form.toDate||null};try{if(editing)await api.patch(`/transactions/${moduleKey}/${editing._id}`,payload);else await api.post(`/transactions/${moduleKey}`,payload);setModal(false);await load();}catch(err){setError(err.response?.data?.message||"Unable to save transaction.");}finally{setSaving(false);}};
  const cancel=async(record)=>{if(!window.confirm("Cancel this transaction?"))return;try{await api.delete(`/transactions/${moduleKey}/${record._id}`);await load();}catch(e){setError(e.response?.data?.message||"Unable to cancel transaction.");}};
  const columns=useMemo(()=>records.slice(0,100),[records]);
  if(!module)return <div className="empty-state"><h3>Transaction section not found</h3></div>;

  return <div className="page-enter">
    <div className="page-heading"><div><div className="eyebrow dark"><span/>{module.group.toUpperCase()}</div><h1>{module.label}</h1><p>Create, track and maintain {module.label.toLowerCase()} records.</p></div>{allowed("create")&&<button className="primary-button" onClick={openCreate}><Plus size={17}/> Add new</button>}</div>
    <div className="table-toolbar"><div className="search-box"><Search size={17}/><input placeholder={`Search ${module.label.toLowerCase()}…`} value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="toolbar-right"><span className="count-label">{records.length} RECORDS</span><button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={16}/></button></div></div>
    {error&&!modal&&<div className="error-message">{error}</div>}
    <div className="data-table-wrap"><PaginatedTable className="data-table"><thead><tr><th>REFERENCE</th><th>DETAILS</th><th>DATE</th><th>CLIENT / EMPLOYEE</th><th>STATUS</th><th className="align-right">ACTIONS</th></tr></thead><tbody>
      {loading?<tr><td colSpan="6" className="table-empty"><LoadingSpinner label="Loading records…" /></td></tr>:columns.map(record=><tr key={record._id}>
        <td><strong>{record.referenceNo||"—"}</strong></td>
        <td><div className="person-cell"><div className="avatar small"><FileText size={14}/></div><div><strong>{record.title}</strong><span>{record.description||record.remarks||"No description"}</span></div></div></td>
        <td>{dateValue(record.transactionDate)||"—"}</td>
        <td>{record.client?.name||record.employee?.name||"—"}</td>
        <td><span className={`status-tag ${["APPROVED","COMPLETED","OPEN"].includes(record.status)?"active":record.status==="REJECTED"||record.status==="CANCELLED"?"inactive":""}`}><i/>{record.status}</span></td>
        <td className="align-right"><div className="row-actions">{allowed("update")&&<button className="icon-button" title="Edit" onClick={()=>openEdit(record)}><Pencil size={15}/></button>}{allowed("delete")&&<button className="subtle-button" onClick={()=>cancel(record)}>Cancel</button>}</div></td>
      </tr>)}{!loading&&!columns.length&&<tr><td colSpan="6" className="table-empty">No records found. Add your first transaction to get started.</td></tr>}
    </tbody></PaginatedTable></div>
    {modal&&createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="form-modal transaction-modal">
      <div className="modal-header"><div><div className="form-kicker">{editing?"UPDATE TRANSACTION":"NEW TRANSACTION"}</div><h2>{editing?"Edit":"Add"} {module.label}</h2><p>Enter the transaction details and save.</p></div><button className="icon-button" onClick={()=>setModal(false)}><X size={19}/></button></div>
      <form noValidate onSubmitCapture={validateRequiredFields} onInput={clearFieldValidation} onChange={clearFieldValidation} onSubmit={save}><div className="form-grid">
        <div className="form-field"><label>Reference number</label><input value={form.referenceNo} onChange={e=>setForm({...form,referenceNo:e.target.value})} placeholder="Auto / manual reference"/></div>
        <div className="form-field"><label>Title *</label><input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Enter title"/></div>
        <div className="form-field"><label>Transaction date *</label><input required type="date" value={form.transactionDate} onChange={e=>setForm({...form,transactionDate:e.target.value})}/></div>
        <div className="form-field"><label>Status</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{["DRAFT","PENDING","APPROVED","REJECTED","COMPLETED","CANCELLED","OPEN","CLOSED"].map(v=><option key={v}>{v}</option>)}</select></div>
        {can(user,"clients","read") && <div className="form-field"><label>Client</label><select value={form.client} onChange={e=>setForm({...form,client:e.target.value})}><option value="">Select client</option>{clients.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></div>}
        {(user?.role==="ADMIN" || can(user,"employees","read")) && <div className="form-field"><label>Assigned employee</label><select value={form.employee} onChange={e=>setForm({...form,employee:e.target.value})}><option value="">Select employee</option>{employees.map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select></div>}
        <div className="form-field"><label>From date</label><input type="date" value={form.fromDate} onChange={e=>setForm({...form,fromDate:e.target.value})}/></div>
        <div className="form-field"><label>To date</label><input type="date" value={form.toDate} onChange={e=>setForm({...form,toDate:e.target.value})}/></div>
        <div className="form-field"><label>Amount</label><input type="number" min="0" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></div>
        <div className="form-field field-wide"><label>Description</label><textarea rows="3" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Add relevant details"/></div>
        <div className="form-field field-wide"><label>Remarks</label><textarea rows="2" value={form.remarks} onChange={e=>setForm({...form,remarks:e.target.value})} placeholder="Additional remarks"/></div>
      </div>{error&&<div className="error-message">{error}</div>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving?<LoadingSpinner inline size="sm" label="Saving…"/>:"Save transaction"}</button></div></form>
    </div></div>,document.body)}
  </div>;
}

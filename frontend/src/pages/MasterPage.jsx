import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Search, Pencil, Archive, X, RefreshCw, Upload } from "lucide-react";
import { useParams } from "react-router-dom";
import api from "../services/api";
import { MODULES, can } from "../utils/modules";
import { useAuth } from "../context/AuthContext";

const fieldConfig = {
  "client-types": [{key:"name",label:"Client group / company heading",required:true},{key:"code",label:"Group code"},{key:"description",label:"Description / SME group notes",wide:true}],
  clients: [
    {key:"name",label:"Client name",required:true},{key:"clientType",label:"Client Group Co. (SME group)",ref:"client-types",required:true,searchable:true},
    {key:"status",label:"Status",options:["ACTIVE","INACTIVE"]},{key:"address",label:"Address",wide:true},
    {key:"state",label:"State name",ref:"states"},{key:"contactNo",label:"Contact mobile"},
    {key:"email",label:"Email ID",type:"email"},{key:"gstNo",label:"GST number"},{key:"panNo",label:"PAN number"},{key:"dateOfBirth",label:"Date of birth",type:"date"},{key:"dateOfIncorporation",label:"Date of incorporation",type:"date"}
  ],
  activities: [{key:"name",label:"Activity name",required:true},{key:"description",label:"Description",wide:true}],
  "sub-activities": [{key:"name",label:"Sub-activity name",required:true},{key:"activity",label:"Select activity",ref:"activities",required:true,searchable:true},{key:"sacCode",label:"HSN / SAC code",ref:"hsn-sac",searchable:true}],
  "assignment-classes": [{key:"name",label:"Assignment class",required:true},{key:"code",label:"Code",required:true},{key:"category",label:"Type",options:["CLIENT_CHARGEABLE_ASSESSMENT","FOC","NON_CHARGEABLE_CREATION_ASSESSMENT","NON_CHARGEABLE_MAINTENANCE_ASSESSMENT","OTHER"]},{key:"description",label:"Description",wide:true}],
  "hsn-sac": [{key:"description",label:"Description",required:true,wide:true},{key:"code",label:"HSN / SAC code",required:true},{key:"codeType",label:"Code type",options:["HSN","SAC"],required:true},{key:"gstRate",label:"Default GST rate (%)",type:"number",required:true},{key:"withinStateRate",label:"Within-state GST rate (%)",type:"number"},{key:"outsideStateRate",label:"Outside-state GST rate (%)",type:"number"}],
  departments: [{key:"name",label:"Department name",required:true},{key:"code",label:"Code"}],
  designations: [{key:"name",label:"Designation name",required:true},{key:"department",label:"Department",ref:"departments",required:true,searchable:true},{key:"code",label:"Code"}],
  employees: [
    {key:"name",label:"Employee name",required:true},{key:"email",label:"Login email",type:"email",required:true},{key:"employeeCode",label:"Employee code"},{key:"employeeClass",label:"Class"},
    {key:"designation",label:"Designation",ref:"designations",searchable:true},{key:"department",label:"Department",ref:"departments",searchable:true},
    {key:"qualification",label:"Qualification"},{key:"dateOfBirth",label:"Date of birth",type:"date"},{key:"dateOfJoining",label:"Date of joining",type:"date"},
    {key:"articleStartDate",label:"Article start date",type:"date"},{key:"bankAccountNo",label:"Bank account number"},{key:"bankName",label:"Bank name"},{key:"workStartTime",label:"Work start time",type:"time"},{key:"workEndTime",label:"Work end time",type:"time"}
  ],
  "document-types": [{key:"name",label:"Document type",required:true},{key:"code",label:"Code"},{key:"description",label:"Description"}],
  "expense-account-heads": [{key:"name",label:"Expense account head",required:true},{key:"code",label:"Code"},{key:"description",label:"Description"}],
  suppliers: [{key:"name",label:"Supplier name",required:true},{key:"supplierCode",label:"Supplier code"},{key:"partyType",label:"Party type"},{key:"gstNo",label:"GST number"},{key:"contactNo",label:"Contact number"},{key:"email",label:"Email",type:"email"},{key:"address",label:"Address",wide:true},{key:"state",label:"State",ref:"states"},{key:"expenseAccountHead",label:"Expense account head",ref:"expense-account-heads"}],
  "charge-types": [{key:"name",label:"Charge name",required:true},{key:"code",label:"Code",required:true},{key:"calculationType",label:"Charge input type",options:["PERCENTAGE","VALUE"],required:true},{key:"percentageComponent",label:"Percentage component",options:["SGST","CGST","IGST"],required:true,showWhen:{key:"calculationType",value:"PERCENTAGE"}},{key:"percentage",label:"Rate (%)",type:"number",required:true,showWhen:{key:"calculationType",value:"PERCENTAGE"}},{key:"value",label:"Amount / value",type:"number",required:true,showWhen:{key:"calculationType",value:"VALUE"}},{key:"appliesToOutOfPocket",label:"Value charge category",options:[{value:"true",label:"Out-of-pocket expense"}],required:true,showWhen:{key:"calculationType",value:"VALUE"}}],
  states: [{key:"name",label:"State name",required:true},{key:"code",label:"Code"},{key:"gstStateCode",label:"GST state code"}],
  currencies: [{key:"name",label:"Currency name",required:true},{key:"code",label:"Currency code",required:true},{key:"symbol",label:"Symbol"}]
};
const titleCase = (value) => value.replace(/[-_]/g," ").replace(/\b\w/g,(c)=>c.toUpperCase());
const displayValue = (value) => value == null || value === "" ? "—" : typeof value === "object" ? value.name || value.code || value._id || JSON.stringify(value) : String(value);

function ReferenceSelect({field,value,onChange}) {
  const [options,setOptions]=useState([]);
  const [query,setQuery]=useState("");
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [loadError,setLoadError]=useState("");
  useEffect(()=>{
    let alive=true;
    setLoading(true);setLoadError("");
    api.get(`/masters/${field.ref}`,{params:{status:"ALL",limit:200}})
      .then(({data})=>{
        if(!alive)return;
        const rows=Array.isArray(data.data)?data.data:[];
        setOptions(rows.filter(x=>!x.status||x.status==="ACTIVE"||x._id===value));
      })
      .catch((err)=>{
        if(!alive)return;
        setOptions([]);
        setLoadError(err.response?.data?.message||`Could not load ${field.label.toLowerCase()} options.`);
      })
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;};
  },[field.ref,field.label,value]);
  const selected=options.find(x=>x._id===value);
  const filtered=options.filter(x=>`${x.name||""} ${x.code||""}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="reference-select">
    <input
      value={open?query:(selected?.name||selected?.code||"")}
      placeholder={loading?`Loading ${field.label.toLowerCase()}…`:`Search and select ${field.label.toLowerCase()}…`}
      aria-label={field.label}
      aria-expanded={open}
      onFocus={()=>{setOpen(true);setQuery("");}}
      onChange={e=>{setQuery(e.target.value);setOpen(true);}}
      onKeyDown={e=>{if(e.key==="Escape"){setOpen(false);setQuery("");}if(e.key==="ArrowDown"&&!open)setOpen(true);}}
      onBlur={()=>setTimeout(()=>setOpen(false),180)}
    />
    {open&&<div className="reference-options">
      {loading?<span>Loading options…</span>:loadError?<span className="reference-error">{loadError}</span>:filtered.length?filtered.map(item=><button type="button" key={item._id} onMouseDown={e=>e.preventDefault()} onClick={()=>{onChange(item._id);setQuery("");setOpen(false);}}>
        {item.name||item.code}{item.code&&item.name?` · ${item.code}`:""}
      </button>):<span>{options.length?"No matching records":"No departments/records available. Add a record in the Departments master first."}</span>}
    </div>}
  </div>;
}

export default function MasterPage() {
  const { moduleKey } = useParams(); const { user } = useAuth(); const module = MODULES.find(m=>m.key===moduleKey);
  const [records,setRecords]=useState([]); const [loading,setLoading]=useState(true); const [search,setSearch]=useState(""); const [modal,setModal]=useState(false); const [editing,setEditing]=useState(null); const [form,setForm]=useState({}); const [error,setError]=useState(""); const [saving,setSaving]=useState(false); const [importing,setImporting]=useState(false); const [importMessage,setImportMessage]=useState(""); const [contactPersons,setContactPersons]=useState([]);
  const fields=fieldConfig[moduleKey]||[{key:"name",label:"Name",required:true}];
  const isAdmin=user?.role==="ADMIN"; const canCreate=can(user,moduleKey,"create")&&(moduleKey!=="employees"||isAdmin); const canUpdate=can(user,moduleKey,"update")&&(moduleKey!=="employees"||isAdmin); const canDelete=can(user,moduleKey,"delete")&&(moduleKey!=="employees"||isAdmin);
  const load=async()=>{setLoading(true);setError("");try{const {data}=await api.get(`/masters/${moduleKey}`,{params:{search,status:"ALL",limit:100}});setRecords(data.data||[]);}catch(e){setError(e.response?.data?.message||"Unable to load records.");}finally{setLoading(false);}};
  useEffect(()=>{load();},[moduleKey]); useEffect(()=>{const t=setTimeout(load,350);return()=>clearTimeout(t);},[search,moduleKey]);
  const columns=useMemo(()=>records.length?Object.keys(records[0]).filter(k=>!['_id','__v','createdAt','updatedAt','id'].includes(k)).slice(0,6):fields.slice(0,4).map(f=>f.key),[records,fields]);
  const todayLocal=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
  const openCreate=()=>{setEditing(null);setForm(moduleKey==="employees"?{dateOfJoining:todayLocal(),loginPassword:""}:{});setContactPersons([]);setError("");setModal(true);};
  const openEdit=record=>{setEditing(record);const next={};fields.forEach(f=>{let v=record[f.key];if(v&&typeof v==='object')v=v._id||"";if(f.type==='date'&&v)v=new Date(v).toISOString().slice(0,10);next[f.key]=v??"";});if(moduleKey==="employees")next.loginPassword="";setForm(next);setContactPersons(Array.isArray(record.contactPersons)?record.contactPersons.map(x=>({name:x.name||"",mobileNo:x.mobileNo||"",email:x.email||"",designation:x.designation||""})):[]);setError("");setModal(true);};
  const save=async e=>{e.preventDefault();setSaving(true);setError("");const payload={};fields.forEach(f=>{if(f.showWhen && form[f.showWhen.key]!==f.showWhen.value)return;const value=form[f.key];if(value!==undefined&&value!=="")payload[f.key]=f.type==='number'?Number(value):f.key==='appliesToOutOfPocket'?value==='true':value;});if(moduleKey==="employees"&&form.loginPassword)payload.loginPassword=form.loginPassword;if(moduleKey==='clients')payload.contactPersons=contactPersons.filter(c=>c.name.trim()||c.mobileNo.trim());if(moduleKey==='charge-types'&&form.calculationType==='VALUE'){payload.percentage=0;payload.percentageComponent=null;payload.appliesToOutOfPocket=true;}if(moduleKey==='charge-types'&&form.calculationType==='PERCENTAGE'){payload.value=0;payload.appliesToOutOfPocket=false;}try{if(editing)await api.patch(`/masters/${moduleKey}/${editing._id}`,payload);else await api.post(`/masters/${moduleKey}`,payload);setModal(false);await load();}catch(e){setError(e.response?.data?.message||"Unable to save record.");}finally{setSaving(false);}};
  const importHsnSac=async e=>{const file=e.target.files?.[0];if(!file)return;setImporting(true);setImportMessage("");setError("");try{const body=new FormData();body.append("file",file);const {data}=await api.post("/masters/hsn-sac/import",body,{headers:{"Content-Type":"multipart/form-data"}});setImportMessage(data.message||"Import completed.");await load();}catch(err){setError(err.response?.data?.message||"Unable to import this file.");}finally{setImporting(false);e.target.value="";}};
  const archive=async record=>{if(!window.confirm(`Deactivate ${displayValue(record.name||record.code)}?`))return;try{await api.delete(`/masters/${moduleKey}/${record._id}`);await load();}catch(e){setError(e.response?.data?.message||"Unable to deactivate record.");}};
  if(!module)return <div className="empty-state"><h3>Section not found</h3></div>;
  return <div className="page-enter"><div className="page-heading"><div><div className="eyebrow dark"><span/>{module.group.toUpperCase()}</div><h1>{module.label}</h1><p>Manage and maintain {module.label.toLowerCase()} records.</p>{moduleKey==='employees'&&!isAdmin&&<p className="muted-note">Employee master details can only be edited by an administrator.</p>}</div>{moduleKey==='hsn-sac'&&canCreate&&<label className="secondary-button import-button"><Upload size={16}/>{importing?"Importing…":"Upload Excel / PDF"}<input type="file" accept=".xlsx,.xls,.csv,.pdf" onChange={importHsnSac} disabled={importing}/></label>}{canCreate&&<button className="primary-button" onClick={openCreate}><Plus size={17}/> Add new</button>}</div>
    <div className="table-toolbar"><div className="search-box"><Search size={17}/><input placeholder={`Search ${module.label.toLowerCase()}…`} value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="toolbar-right"><span className="count-label">{records.length} RECORDS</span><button className="icon-button" onClick={load} title="Refresh"><RefreshCw size={16}/></button></div></div>
    {importMessage&&<div className="success-message">{importMessage}</div>}{error&&!modal&&<div className="error-message">{error}</div>}<div className="data-table-wrap"><table className="data-table"><thead><tr>{columns.map(c=><th key={c}>{titleCase(c)}</th>)}<th>Status</th>{(canUpdate||canDelete)&&<th className="align-right">Actions</th>}</tr></thead><tbody>{loading?<tr><td colSpan={columns.length+2} className="table-empty">Loading records…</td></tr>:records.map(r=><tr key={r._id}>{columns.map(c=><td key={c}>{displayValue(r[c])}</td>)}<td><span className={`status-tag ${(r.status||'ACTIVE')==='ACTIVE'?'active':'inactive'}`}><i/>{r.status||'ACTIVE'}</span></td>{(canUpdate||canDelete)&&<td className="align-right"><div className="row-actions">{canUpdate&&<button className="icon-button" title="Edit" onClick={()=>openEdit(r)}><Pencil size={15}/></button>}{canDelete&&<button className="icon-button danger-hover" title="Deactivate" onClick={()=>archive(r)}><Archive size={15}/></button>}</div></td>}</tr>)}{!loading&&!records.length&&<tr><td colSpan={columns.length+2} className="table-empty">No records found. {canCreate?'Add your first record to get started.':'Contact your administrator if you need create access.'}</td></tr>}</tbody></table></div>
    {modal&&createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="form-modal"><div className="modal-header"><div><div className="form-kicker">{editing?'UPDATE RECORD':'NEW RECORD'}</div><h2>{editing?'Edit':'Add'} {module.label}</h2><p>Enter the details below and save your changes.</p></div><button className="icon-button" onClick={()=>setModal(false)}><X size={19}/></button></div><form onSubmit={save}><div className="form-grid">{fields.filter(f=>!f.showWhen||form[f.showWhen.key]===f.showWhen.value).map(f=><div className={`form-field ${f.wide?'field-wide':''}`} key={f.key}><label>{f.label}{f.required?' *':''}</label>{f.ref?<ReferenceSelect field={f} value={form[f.key]||''} onChange={v=>setForm({...form,[f.key]:v})}/>:f.options?<select required={!!f.required} value={form[f.key]??''} onChange={e=>setForm({...form,[f.key]:e.target.value})}><option value="">Select {f.label}</option>{f.options.map(o=>{const value=typeof o==='string'?o:o.value;const label=typeof o==='string'?o.replaceAll('_',' '):o.label;return <option key={value} value={value}>{label}</option>;})}</select>:<input type={f.type||'text'} required={!!f.required} value={form[f.key]??''} onChange={e=>setForm({...form,[f.key]:e.target.value})} placeholder={`Enter ${f.label.toLowerCase()}`}/>}</div>)}</div>{moduleKey==="employees"&&<div className="employee-login-setup"><div><strong>Employee login access</strong><span>{editing?"Leave blank to keep the current password.":"A login account will be created automatically and appear in Employee Access."}</span></div><div className="form-field"><label>{editing?"Reset login password (optional)":"Initial login password *"}</label><input type="password" minLength="8" required={!editing} value={form.loginPassword||""} onChange={e=>setForm({...form,loginPassword:e.target.value})} placeholder="At least 8 characters"/></div></div>}{moduleKey==='clients'&&<section className="contact-repeater"><div className="repeater-heading"><div><strong>Contact persons</strong><span>Add one or more client contacts</span></div><button type="button" className="secondary-button" onClick={()=>setContactPersons([...contactPersons,{name:'',mobileNo:'',email:'',designation:''}])}><Plus size={14}/> Add contact</button></div>{contactPersons.map((person,index)=><div className="contact-person-row" key={index}><div className="form-grid"><div className="form-field"><label>Contact person name *</label><input value={person.name} onChange={e=>setContactPersons(contactPersons.map((c,i)=>i===index?{...c,name:e.target.value}:c))} required placeholder="Full name"/></div><div className="form-field"><label>Mobile number</label><input value={person.mobileNo} onChange={e=>setContactPersons(contactPersons.map((c,i)=>i===index?{...c,mobileNo:e.target.value}:c))} placeholder="Mobile number"/></div><div className="form-field"><label>Email</label><input type="email" value={person.email} onChange={e=>setContactPersons(contactPersons.map((c,i)=>i===index?{...c,email:e.target.value}:c))} placeholder="Email address"/></div><div className="form-field"><label>Designation</label><input value={person.designation} onChange={e=>setContactPersons(contactPersons.map((c,i)=>i===index?{...c,designation:e.target.value}:c))} placeholder="Role / designation"/></div></div><button type="button" className="remove-contact" onClick={()=>setContactPersons(contactPersons.filter((_,i)=>i!==index))}><X size={14}/> Remove</button></div>)}</section>}{moduleKey==='hsn-sac'&&<p className="muted-note">Manual entry is available here. Excel/CSV imports use Code, Description and GST Rate columns. PDF import supports selectable text with rows formatted as code, description and rate.</p>}{error&&<div className="error-message">{error}</div>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving?'Saving…':'Save record'}</button></div></form></div></div>,document.body)}
  </div>;
}

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, KeyRound, Plus, Search, ShieldCheck, UserRound, X, Trash2 } from "lucide-react";
import api from "../services/api";
import { MODULES, ACTIONS } from "../utils/modules";
import { validateRequiredFields, clearFieldValidation } from "../utils/validateForm";

const emptyForm = { name: "", email: "", password: "", role: "EMPLOYEE", userCategory: "DEPARTMENT", employeeId: "", permissions: [] };

export default function Employees() {
  const [users, setUsers] = useState([]);
  const [employeeRecords, setEmployeeRecords] = useState([]);
  const [catalog, setCatalog] = useState(MODULES);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [usersRes, catalogRes, employeesRes] = await Promise.all([
        api.get("/auth/users"),
        api.get("/auth/permissions/catalog"),
        api.get("/masters/employees",{params:{status:"ACTIVE",limit:200}})
      ]);
      setUsers(usersRes.data.data);
      setCatalog(catalogRes.data.modules);
      setEmployeeRecords(employeesRes.data.data||[]);
    } catch (e) { setError(e.response?.data?.message || "Unable to load employees."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!modal) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [modal]);

  const filtered = useMemo(() => users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(query.toLowerCase())), [users, query]);
  const selected = (module, action) => Boolean(form.permissions.find((p) => p.module === module)?.actions.includes(action));

  const toggle = (module, action, checked) => {
    setForm((current) => {
      const map = new Map(current.permissions.map((p) => [p.module, [...p.actions]]));
      const actions = map.get(module) || [];
      const next = checked ? [...new Set([...actions, action])] : actions.filter((a) => a !== action);
      if (next.length) map.set(module, next); else map.delete(module);
      return { ...current, permissions: [...map.entries()].map(([key, values]) => ({ module: key, actions: values })) };
    });
  };

  const openCreate = () => { setEditing(null); setForm(emptyForm); setError(""); setModal(true); };
  const openEdit = (user) => { setEditing(user); setForm({ name: user.name, email: user.email, password: "", role: user.role || "EMPLOYEE", userCategory:user.userCategory || (user.role==="PARTNER"?"PROFESSIONAL_TEAM":"DEPARTMENT"), employeeId: user.employeeId?._id||user.employeeId||"", permissions: user.permissions || [] }); setError(""); setModal(true); };

  const save = async (e) => {
    e.preventDefault(); setError(""); setSaving(true);
    try {
      if (editing) {
        await api.patch(`/auth/users/${editing.id}/permissions`, { permissions: form.permissions });
        await api.patch(`/auth/users/${editing.id}`, { name: form.name, email: form.email, userCategory:form.userCategory, employeeId: form.employeeId||null, ...(form.password ? { password: form.password } : {}) });
      } else {
        await api.post("/auth/users", form);
      }
      setModal(false); await load();
    } catch (e) { setError(e.response?.data?.message || "Could not save employee."); }
    finally { setSaving(false); }
  };

  const toggleActive = async (user) => {
    try { await api.patch(`/auth/users/${user.id}`, { isActive: !user.isActive }); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not update account."); }
  };

  const removeEmployee = async (user) => {
    if (!window.confirm(`PERMANENT DELETE\n\nDelete ${user.name}, their employee master, login account and ALL associated MIS records including time sheets, planning, leave, overtime and related transactions? This cannot be undone.`)) return;
    if (window.prompt(`Type DELETE to permanently delete ${user.name}:`) !== "DELETE") return;
    try { await api.delete(`/auth/users/${user.id}`); await load(); }
    catch (e) { setError(e.response?.data?.message || "Could not remove employee."); }
  };

  const grouped = catalog.reduce((acc, m) => { (acc[m.group] ||= []).push(m); return acc; }, {});

  return <div className="page-enter">
    <div className="page-heading">
      <div><div className="eyebrow dark"><span/> ADMINISTRATION</div><h1>Employee access</h1><p>Create employee and partner accounts and assign section-wise permissions.</p></div>
      <button className="primary-button" onClick={openCreate}><Plus size={17}/> Add employee</button>
    </div>
    <div className="permission-explainer"><div className="banner-icon"><KeyRound size={20}/></div><div><strong>Access is controlled by section and action</strong><p>Employees only see headings where they have Read access. Create, Update and Delete permissions control the available operations and are also enforced by the backend.</p></div></div>
    <div className="table-toolbar"><div className="search-box"><Search size={17}/><input placeholder="Search employees…" value={query} onChange={(e)=>setQuery(e.target.value)}/></div><span className="count-label">{filtered.length} EMPLOYEES</span></div>
    {error && !modal && <div className="error-message">{error}</div>}
    <div className="data-table-wrap"><table className="data-table">
      <thead><tr><th>EMPLOYEE</th><th>ROLE</th><th>ACCESS SECTIONS</th><th>STATUS</th><th className="align-right">ACTIONS</th></tr></thead>
      <tbody>
        {loading ? <tr><td colSpan="5" className="table-empty">Loading employees…</td></tr> :
        filtered.map((u) => <tr key={u.id}>
          <td><div className="person-cell"><div className="avatar small">{u.name.slice(0,1).toUpperCase()}</div><div><strong>{u.name}</strong><span>{u.email}</span></div></div></td>
          <td><span className={`role-tag ${u.role === "ADMIN" ? "admin" : ""}`}>{u.role === "ADMIN" ? "SYSTEM ADMIN" : (u.userCategory||"DEPARTMENT").replaceAll("_"," ")}</span></td>
          <td>{u.role === "ADMIN" ? "All sections" : `${u.permissions.filter((p)=>p.actions.includes("read")).length} sections`}</td>
          <td><span className={`status-tag ${u.isActive ? "active" : "inactive"}`}><i/>{u.isActive ? "Active" : "Disabled"}</span></td>
          <td className="align-right">{u.role !== "ADMIN" && <div className="row-actions"><button className="text-button" onClick={()=>openEdit(u)}>Manage access</button><button className="subtle-button" onClick={()=>toggleActive(u)}>{u.isActive ? "Disable" : "Enable"}</button><button className="subtle-button danger-hover" onClick={()=>removeEmployee(u)} title="Permanently delete employee and associated data"><Trash2 size={14}/> Remove</button></div>}</td>
        </tr>)}
        {!loading && !filtered.length && <tr><td colSpan="5" className="table-empty">No employees found.</td></tr>}
      </tbody>
    </table></div>

    {modal && createPortal(<div className="modal-backdrop permission-backdrop" onMouseDown={(e)=>{if(e.target===e.currentTarget)setModal(false);}}>
      <div className="permission-modal">
        <div className="modal-header"><div><div className="form-kicker">{editing ? "EMPLOYEE SETTINGS" : "NEW ACCOUNT"}</div><h2>{editing ? "Manage employee access" : "Create employee"}</h2><p>Choose the exact sections and actions this employee needs.</p></div><button className="icon-button" onClick={()=>setModal(false)}><X size={19}/></button></div>
        <form noValidate onSubmitCapture={validateRequiredFields} onInput={clearFieldValidation} onChange={clearFieldValidation} onSubmit={save}>
          <div className="form-grid">
            <div className="form-field"><label>Firm team / role</label><select value={form.userCategory} onChange={e=>setForm({...form,userCategory:e.target.value,role:e.target.value==="PROFESSIONAL_TEAM"?"PARTNER":"EMPLOYEE"})}><option value="HR_ADMIN">HR Admin</option><option value="PROFESSIONAL_TEAM">Professional Team (Partner / Manager)</option><option value="DEPARTMENT">Department</option></select><small>Only Professional Team users are selectable as Responsible Partner and Responsible Manager.</small></div>
            <div className="form-field"><label>Full name</label><input value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} required placeholder="Employee name"/></div>
            <div className="form-field"><label>Email address</label><input type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})} required placeholder="employee@company.com"/></div>
            <div className="form-field full"><label>{editing ? "Reset password (optional)" : "Temporary password"}</label><input type="password" value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})} minLength="8" required={!editing} placeholder="At least 8 characters"/></div>
          </div>
          {form.role === "EMPLOYEE" && <div className="form-field employee-link-field"><label>Link Employee master record</label><select value={form.employeeId} onChange={e=>setForm({...form,employeeId:e.target.value})}><option value="">Auto-match by email or unique name</option>{employeeRecords.map(employee=><option key={employee._id} value={employee._id}>{employee.name}{employee.employeeCode?` · ${employee.employeeCode}`:""}</option>)}</select><small>Link this login to the employee's department and designation. This avoids requiring the login email and Employee master email to be identical.</small></div>}
          <div className="permission-title"><div><strong>Choose section access</strong><span>Select the actions allowed for each subheading. Enable View to make that subheading appear in the user's sidebar.</span></div><div className="permission-title-actions"><span className="count-label">{form.permissions.filter(p=>p.actions.includes("read")).length} VISIBLE</span><button type="button" className="permission-clear" onClick={()=>setForm(current=>({...current,permissions:[]}))}>Clear all</button></div></div>
          <div className="permission-groups">
            {Object.entries(grouped).map(([group, modules])=><div className="permission-group" key={group}>
              <div className="permission-group-title">{group}</div>
              {modules.map((m)=><div className="permission-module" key={m.key}>
                <div className="permission-module-name">
                  <strong>{m.label}</strong>
                  <small>{selected(m.key,"read") ? "Visibl  e in user's navigation" : "Hidden from user's navigation"}</small>
                </div>
                <div className="permission-actions">
                  {ACTIONS.map((action)=><label className={`permission-check ${selected(m.key,action)?"is-selected":""}`} key={action}>
                    <input type="checkbox" checked={selected(m.key,action)} onChange={(e)=>toggle(m.key,action,e.target.checked)}/>
                    <span>{action==="read"?"View":action==="create"?"Add":action==="update"?"Edit":"Delete"}</span>
                  </label>)}
                </div>
              </div>)}
            </div>)}
          </div>
          {error && <div className="error-message">{error}</div>}
          <div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : editing ? "Save permissions" : "Create employee"}</button></div>
        </form>
      </div>
    </div>, document.body)}
  </div>;
}

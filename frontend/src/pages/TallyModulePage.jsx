import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Database, Save, Plus, Trash2, RefreshCw, Info, DownloadCloud, Search, ChevronDown, Check } from 'lucide-react';
import TallyIntegrationPage from './TallyIntegrationPage';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { can } from '../utils/modules';

const modules = {
  settings: { title:'Tally Setting', desc:'Select the TallyPrime company and configure shared integration details.', kind:'settings' },
  'customer-ledger': { title:'Customer & Tally A/c Link', desc:'Link each MIS client to its debtor ledger in TallyPrime.', kind:'mapping', left:'MIS Customer', master:'clients' },
  'activity-ledger': { title:'Sub-Activity & Tally A/c Link', desc:'Link each MIS sub-activity to its billing ledger in TallyPrime.', kind:'mapping', left:'MIS Sub-Activity', master:'sub-activities' },
  'charge-ledger': { title:'Charges & Tally A/c Link', desc:'Link each MIS charge type to its TallyPrime ledger.', kind:'mapping', left:'MIS Charge', master:'charge-types' },
  'expense-ledger': { title:'Out of Pocket Expenses & Tally A/c Link', desc:'Link each MIS expense account head to its TallyPrime ledger.', kind:'mapping', left:'Expense Account Head', master:'expense-account-heads' },
  'invoice-posting': { title:'Invoice Posting to Tally', desc:'Review invoice data and its ledger mappings before posting is enabled.', kind:'invoice' },
  'expense-posting': { title:'Expenses Voucher Posting Tally', desc:'Review expense data and its ledger mappings before posting is enabled.', kind:'expense' },
  'sync-history': { title:'Sync & Approval History', desc:'Review Tally synchronization runs and approval history.', kind:'history' }
};
const cls = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500';

function SearchableSelect({ value, onChange, options, placeholder, searchPlaceholder = 'Type to search…', disabled = false, className = cls }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const selected = options.find(option => String(option.value) === String(value));
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? options.filter(option => String(option.label).toLocaleLowerCase().includes(term)) : options;
  }, [options, query]);
  useEffect(() => {
    if (!open) return undefined;
    const close = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => { if (open) requestAnimationFrame(() => inputRef.current?.focus()); }, [open]);
  const choose = option => { onChange(option.value); setQuery(''); setOpen(false); };
  return <div ref={rootRef} className={`mis-search-dropdown ${open ? 'is-open' : ''}`}>
    <button type="button" disabled={disabled} className={`${className} mis-search-trigger`} aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen(current => !current); setQuery(''); }}>
      <span className={selected ? 'has-value' : 'is-placeholder'}>{selected?.label || placeholder}</span>
      <ChevronDown size={17} className="mis-chevron" />
    </button>
    {open && <div className="mis-search-menu">
      <div className="mis-search-input-wrap"><Search size={16}/><input ref={inputRef} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); if (event.key === 'Enter' && filtered[0]) { event.preventDefault(); choose(filtered[0]); } }} /></div>
      <div className="mis-search-options" role="listbox">
        <button type="button" className={!value ? 'selected' : ''} onClick={() => { onChange(''); setQuery(''); setOpen(false); }}>{placeholder}</button>
        {filtered.map(option => <button type="button" role="option" aria-selected={String(option.value) === String(value)} key={option.value} className={String(option.value) === String(value) ? 'selected' : ''} onClick={() => choose(option)}><span>{option.label}</span>{String(option.value) === String(value) && <Check size={15}/>}</button>)}
        {!filtered.length && <span className="mis-search-empty">No matching options found.</span>}
      </div>
      <div className="mis-search-count">{filtered.length} of {options.length} options</div>
    </div>}
  </div>;
}

export default function TallyModulePage() {
  const { user } = useAuth();
  const location = useLocation();
  const key = location.pathname.split('/').filter(Boolean)[1] || 'settings';
  const meta = modules[key];
  const [settings,setSettings] = useState({companyName:'',tallyUrl:'',financialYear:'',gstin:'',state:''});
  const [companies,setCompanies] = useState([]);
  const [ledgers,setLedgers] = useState([]);
  const [masters,setMasters] = useState([]);
  const [rows,setRows] = useState([]);
  const [selectedMaster,setSelectedMaster] = useState('');
  const [selectedLedger,setSelectedLedger] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [form,setForm] = useState({reference:'',date:new Date().toISOString().slice(0,10),party:'',ledger:'',amount:'',narration:''});
  const [draft,setDraft] = useState(null);
  const hasPermission = user?.role === 'ADMIN' || (!!meta && key !== 'settings' && can(user,key,'read'));
  const canCreate = user?.role === 'ADMIN' || can(user,key,'create');
  const canDelete = user?.role === 'ADMIN' || can(user,key,'delete');

  const loadSettings = useCallback(async () => {
    if (user?.role !== 'ADMIN') return;
    try { const {data} = await api.get('/tally/settings'); setSettings(data.item || {}); }
    catch (e) { setError(e.response?.data?.message || 'Could not load shared Tally settings.'); }
  },[user?.role]);
  const loadCompanies = async () => {
    setBusy(true); setError('');
    try { const {data} = await api.get('/tally/catalog',{params:{type:'companies'}}); setCompanies(data.items || []); setMessage(`${(data.items||[]).length} company records loaded from TallyPrime.`); }
    catch(e) { setError(e.response?.data?.message || 'Could not connect to TallyPrime. Check that TallyPrime and its HTTP interface are running.'); }
    finally { setBusy(false); }
  };
  const loadLedgers = async () => {
    if (!settings.companyName) { setError('The System Admin must select and save the shared TallyPrime company in Tally Setting first.'); return; }
    setBusy(true); setError('');
    try { const {data} = await api.get('/tally/catalog',{params:{type:'ledgers',company:settings.companyName,moduleKey:key}}); setLedgers(data.items || []); setMessage(`${(data.items||[]).length} ledger records loaded from ${settings.companyName}.`); }
    catch(e) { setError(e.response?.data?.message || 'Could not load TallyPrime ledgers.'); }
    finally { setBusy(false); }
  };
  const loadMappings = useCallback(async () => {
    if (meta?.kind !== 'mapping') return;
    try { const {data} = await api.get('/tally/mappings',{params:{moduleKey:key}}); setRows(data.items || []); }
    catch(e) { setError(e.response?.data?.message || 'Could not load saved mappings.'); }
  },[key,meta?.kind]);
  useEffect(() => { setError(''); setMessage(''); setLedgers([]); setRows([]); setMasters([]); setSelectedMaster(''); setSelectedLedger(''); if (key==='settings') loadSettings(); },[key,loadSettings]);
  useEffect(() => {
    if (meta?.kind !== 'mapping') return;
    let live = true;
    // Use a Tally-scoped endpoint so mapping users do not also need separate
    // Client/Master permissions just to populate these dropdowns.
    Promise.all([
      api.get('/tally/mis-catalog',{params:{moduleKey:key}}),
      api.get('/tally/context')
    ]).then(([masterResponse, contextResponse])=>{
      if (!live) return;
      const items = Array.isArray(masterResponse.data.items) ? masterResponse.data.items : [];
      setMasters(items.map(item=>({id:item.id,name:item.name})).filter(item=>item.id && item.name));
      const shared = contextResponse.data.item || {};
      setSettings(old=>({...old, ...shared}));
      if (shared.companyName) {
        api.get('/tally/catalog',{params:{type:'ledgers',company:shared.companyName,moduleKey:key}})
          .then(({data})=>{if(live)setLedgers(Array.isArray(data.items)?data.items:[]);})
          .catch(e=>{if(live)setError(e.response?.data?.message || 'Could not load TallyPrime ledgers. Check the Tally connector connection.');});
      }
    }).catch(e=>{if(live)setError(e.response?.data?.message || `Could not load ${meta.left} records or shared Tally settings.`);});
    loadMappings();
    return ()=>{live=false;};
  },[key,meta?.kind,loadMappings]);

  const saveSettings = async () => {
    setBusy(true); setError('');
    try { const {data} = await api.put('/tally/settings',settings); setSettings(data.item); setMessage('Tally settings saved centrally. Authorized employees will use the same company.'); }
    catch(e) { setError(e.response?.data?.message || 'Unable to save Tally settings.'); }
    finally { setBusy(false); }
  };
  const addMapping = async () => {
    const master = masters.find(item=>item.id===selectedMaster);
    const ledger = ledgers.find(item=>item.name===selectedLedger);
    if (!master || !ledger) { setError('Select both an MIS master and a Tally ledger.'); return; }
    setBusy(true); setError('');
    try { await api.post('/tally/mappings',{moduleKey:key,misRecordId:master.id,misName:master.name,tallyLedgerName:ledger.name}); setMessage('Mapping saved.'); setSelectedMaster(''); setSelectedLedger(''); await loadMappings(); }
    catch(e) { setError(e.response?.data?.message || 'Unable to save mapping.'); }
    finally { setBusy(false); }
  };
  const deleteMapping = async (id) => {
    setBusy(true); setError('');
    try { await api.delete(`/tally/mappings/${id}`); setRows(old=>old.filter(row=>row._id!==id)); setMessage('Mapping deleted.'); }
    catch(e) { setError(e.response?.data?.message || 'Unable to delete mapping.'); }
    finally { setBusy(false); }
  };
  const selectedCompany = useMemo(()=>settings.companyName || 'No company selected',[settings.companyName]);

  if (!meta) return <TallyIntegrationPage/>;
  if (key==='settings' && user?.role!=='ADMIN') return <div className="rounded-xl border border-amber-200 bg-amber-50 p-6"><h2 className="font-semibold text-amber-900">Administrator only</h2><p className="mt-1 text-sm text-amber-800">Only the System Admin can configure the shared TallyPrime company.</p></div>;
  if (!hasPermission) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-6"><h2 className="font-semibold text-amber-900">Access not granted</h2><p className="mt-1 text-sm text-amber-800">Ask your System Admin to grant this section through the existing Employee Access screen.</p></div>;
  if (meta.kind==='history') return <TallyIntegrationPage/>;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2 text-sm text-slate-500"><Database size={16}/> Modules / Tally Interface</div><h1 className="mt-2 text-2xl font-semibold text-slate-900">{meta.title}</h1><p className="mt-1 text-sm text-slate-500">{meta.desc}</p></div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">{selectedCompany}</span></div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}{message && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
    {meta.kind==='settings' && <section className="max-w-3xl rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Shared company connection</h2><p className="mt-1 text-sm text-slate-500">Fetch companies from TallyPrime and select the company used by MIS. These settings are stored centrally, not in an individual browser.</p><div className="mt-5 grid gap-4"><label className="text-sm font-medium text-slate-700">TallyPrime HTTP URL<input className={cls} value={settings.tallyUrl||''} placeholder="http://127.0.0.1:9000" onChange={e=>setSettings(old=>({...old,tallyUrl:e.target.value.trim()}))}/><span className="mt-1 block text-xs font-normal text-slate-500">Enter the URL reachable from the MIS backend or local connector, including the port.</span></label></div><div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]"><label className="text-sm font-medium text-slate-700">TallyPrime Company<SearchableSelect value={settings.companyName||''} onChange={value=>setSettings(old=>({...old,companyName:value}))} placeholder="Select a company from TallyPrime" searchPlaceholder="Search TallyPrime companies…" options={companies.map(item=>({value:item.name,label:item.name}))}/><input className={cls} value={settings.companyName||''} placeholder="Or enter an existing TallyPrime company name" onChange={e=>setSettings(old=>({...old,companyName:e.target.value}))}/><span className="mt-1 block text-xs font-normal text-slate-500">Use this if company discovery is unavailable. The company must already exist in TallyPrime; this does not create a company in Tally.</span></label><button type="button" onClick={loadCompanies} disabled={busy} className="self-end rounded-lg border border-indigo-200 px-4 py-2.5 text-sm font-medium text-indigo-700 disabled:opacity-50"><RefreshCw size={15} className="mr-2 inline"/>{busy?'Loading…':'Fetch companies'}</button></div><div className="mt-4 grid gap-4 sm:grid-cols-3">{[['financialYear','Financial Year','2026-27'],['gstin','GSTIN','15-character GSTIN'],['state','State','Maharashtra']].map(([name,label,placeholder])=><label key={name} className="text-sm font-medium text-slate-700">{label}<input className={cls} value={settings[name]||''} placeholder={placeholder} maxLength={name==='gstin'?15:undefined} onChange={e=>setSettings(old=>({...old,[name]:name==='gstin'?e.target.value.toUpperCase():e.target.value}))}/></label>)}</div><button type="button" onClick={saveSettings} disabled={busy||!settings.companyName} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"><Save size={15}/> Save shared settings</button><p className="mt-3 text-xs text-slate-500">The saved URL is shared by all authorized MIS users. Keep TallyPrime accessible only through your secured office network or local connector; do not expose its port publicly.</p></section>}
    {meta.kind==='mapping' && <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Map MIS records to TallyPrime ledgers</h2><p className="mt-1 text-sm text-slate-500">Both lists are loaded from their respective systems. Select records; no manual ledger-name entry is required.</p><div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr_auto]"><label className="text-sm text-slate-600">{meta.left}<SearchableSelect value={selectedMaster} onChange={setSelectedMaster} placeholder="Select MIS record" searchPlaceholder="Search MIS records…" options={masters.map(item=>({value:item.id,label:item.name}))}/><span className="mt-1 block text-xs text-slate-400">{masters.length} active MIS records</span></label><label className="text-sm text-slate-600">Tally Ledger<SearchableSelect value={selectedLedger} onChange={setSelectedLedger} placeholder="Select Tally ledger" searchPlaceholder="Search TallyPrime ledgers…" options={ledgers.map(item=>({value:item.name,label:item.name}))}/><span className="mt-1 block text-xs text-slate-400">{ledgers.length} ledger records loaded</span></label><div className="flex items-end gap-2"><button type="button" onClick={loadLedgers} disabled={busy} className="rounded-lg border border-indigo-200 px-3 py-2.5 text-sm font-medium text-indigo-700 disabled:opacity-50"><DownloadCloud size={15} className="mr-1 inline"/>Fetch ledgers</button><button type="button" onClick={addMapping} disabled={busy||!canCreate||!selectedMaster||!selectedLedger} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"><Plus size={15} className="mr-1 inline"/>Add</button></div></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">{meta.left}</th><th className="p-3">Tally Ledger</th><th className="p-3">Updated</th><th className="p-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(row=><tr key={row._id}><td className="p-3">{row.misName}</td><td className="p-3">{row.tallyLedgerName}</td><td className="p-3 text-slate-500">{row.updatedAt?new Date(row.updatedAt).toLocaleDateString(): '—'}</td><td className="p-3">{canDelete&&<button type="button" disabled={busy} onClick={()=>deleteMapping(row._id)} className="text-red-600 disabled:opacity-50" aria-label="Delete mapping"><Trash2 size={16}/></button>}</td></tr>)}{rows.length===0&&<tr><td colSpan="4" className="p-5 text-center text-slate-500">No saved mappings for this company.</td></tr>}</tbody></table></div></section>}
    {(meta.kind==='invoice'||meta.kind==='expense') && <section className="max-w-3xl rounded-xl border border-slate-200 bg-white p-5"><div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><Info size={18} className="mt-0.5 shrink-0"/>Draft and validation only. This version does not post accounting vouchers into TallyPrime.</div><div className="grid gap-4 sm:grid-cols-2">{[['reference',meta.kind==='invoice'?'Invoice Number':'Voucher Reference'],['date','Voucher Date'],['party',meta.kind==='invoice'?'Customer / Debtor':'Payee / Party'],['ledger',meta.kind==='invoice'?'Sales Ledger':'Expense Ledger'],['amount','Amount (₹)']].map(([name,label])=><label key={name} className="text-sm font-medium text-slate-700">{label}<input className={cls} type={name==='date'?'date':name==='amount'?'number':'text'} min={name==='amount'?'0':undefined} value={form[name]} onChange={e=>setForm(old=>({...old,[name]:e.target.value}))}/></label>)}<label className="text-sm font-medium text-slate-700 sm:col-span-2">Narration<textarea className={cls} rows="3" value={form.narration} onChange={e=>setForm(old=>({...old,narration:e.target.value}))}/></label></div><button type="button" onClick={()=>setDraft({...form,amount:Number(form.amount)})} disabled={!form.reference||!form.party||!form.ledger||!(Number(form.amount)>0)} className="mt-4 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40">Validate draft</button>{draft&&<div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm"><strong>Draft prepared — not posted to TallyPrime</strong><pre className="mt-2 whitespace-pre-wrap text-xs">{JSON.stringify(draft,null,2)}</pre></div>}</section>}
  </div>;
}

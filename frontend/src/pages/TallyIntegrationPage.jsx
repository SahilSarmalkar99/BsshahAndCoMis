import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock3, Database, FileSearch, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import api from '../services/api';

const pretty = (key = '') => key.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

export default function TallyIntegrationPage() {
  const [status, setStatus] = useState(null);
  const [runs, setRuns] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const [comment, setComment] = useState('');
  const [syncingNow, setSyncingNow] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [s, r, a] = await Promise.all([
        api.get('/tally/status'), api.get('/tally/sync-runs'), api.get('/tally/approvals')
      ]);
      setStatus(s.data); setRuns(r.data.items || []); setApprovals(a.data.items || []);
    } catch (e) { setError(e.response?.data?.message || 'Unable to load Tally integration data.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const runSyncNow = async () => {
    setSyncingNow(true); setError(''); setNotice('');
    try { const response = await api.post('/tally/sync-now'); setNotice(response.data.message || 'Synchronization completed.'); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Could not run scheduled synchronization.'); }
    finally { setSyncingNow(false); }
  };

  const review = async (item, decision) => {
    setBusy(item._id); setError(''); setNotice('');
    try {
      const response = await api.post(`/tally/approvals/${item._id}/review`, { decision, comment });
      setNotice(response.data.message); setSelected(null); setComment(''); await load();
    } catch (e) { setError(e.response?.data?.message || 'Could not save approval decision.'); }
    finally { setBusy(''); }
  };

  const openPayload = async (run) => {
    setBusy(run._id); setError('');
    try { const response = await api.get(`/tally/sync-runs/${run._id}/payload`); setSelected({ run, payload: response.data.item.payload }); }
    catch (e) { setError(e.response?.data?.message || 'Could not load report preview.'); }
    finally { setBusy(''); }
  };

  if (loading) return <div className="p-8 text-sm text-slate-500">Loading TallyPrime integration…</div>;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><div className="flex items-center gap-2 text-sm text-slate-500"><Database size={16}/> Integrations / TallyPrime</div><h1 className="mt-2 text-2xl font-semibold text-slate-900">TallyPrime Automation</h1><p className="mt-1 text-sm text-slate-500">Scheduled read-only accounting sync, report review and audit history. Automatic interval is configured on the backend with TALLY_AUTO_SYNC_INTERVAL_MINUTES.</p></div>
      <div className="flex flex-wrap gap-2"><button onClick={runSyncNow} disabled={syncingNow} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"><RefreshCw size={15} className={syncingNow ? 'animate-spin' : ''}/>{syncingNow ? 'Syncing…' : 'Run sync now'}</button><button onClick={load} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"><RefreshCw size={15}/> Refresh</button></div>
    </div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><div className="flex items-center gap-2 text-sm text-emerald-800"><ShieldCheck size={17}/> Security mode</div><div className="mt-2 text-xl font-semibold text-emerald-950">Read-only</div><p className="mt-1 text-xs text-emerald-800">Tally write operations disabled in this integration.</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><Activity size={17}/> Agent credentials</div><div className="mt-2 text-xl font-semibold text-slate-900">{status?.agentConfigured ? 'Configured' : 'Not configured'}</div><p className="mt-1 text-xs text-slate-500">Requires a 32+ character server secret.</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><Clock3 size={17}/> Latest sync</div><div className="mt-2 text-base font-semibold text-slate-900">{status?.latestSync ? new Date(status.latestSync.syncedAt).toLocaleString() : 'No sync yet'}</div><p className="mt-1 text-xs text-slate-500">{status?.latestSync ? `${status.latestSync.companyName} · ${pretty(status.latestSync.reportKey)}` : 'Waiting for local agent data.'}</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-500"><FileSearch size={17}/> Pending reviews</div><div className="mt-2 text-xl font-semibold text-slate-900">{status?.pendingApprovals || 0}</div><p className="mt-1 text-xs text-slate-500">Report review queue.</p></div>
    </div>

    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4"><h2 className="font-semibold text-slate-900">Human review queue</h2><p className="mt-1 text-sm text-slate-500">Review the report summary before marking it reviewed. This approval does not post data to TallyPrime or file a return.</p></div>
      <div className="divide-y divide-slate-100">
        {approvals.length === 0 && <div className="p-6 text-sm text-slate-500">No review requests yet.</div>}
        {approvals.map((item) => <div key={item._id} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-medium text-slate-900">{item.title}</div><div className="mt-1 text-xs text-slate-500">{item.companyName} · {new Date(item.createdAt).toLocaleString()}</div></div><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.status === 'PENDING' ? 'bg-amber-50 text-amber-800' : item.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>{item.status}</span></div>
          <p className="mt-3 max-w-4xl whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.summary}</p>
          {item.status === 'PENDING' ? <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy === item._id} onClick={() => { setSelected({ approval: item }); setComment(''); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50">Review decision</button></div> : <p className="mt-2 text-xs text-slate-500">Reviewed {item.reviewedAt ? new Date(item.reviewedAt).toLocaleString() : ''}{item.reviewComment ? ` · ${item.reviewComment}` : ''}</p>}
        </div>)}
      </div>
    </section>

    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4"><h2 className="font-semibold text-slate-900">Synchronization history</h2><p className="mt-1 text-sm text-slate-500">Only allowlisted TallyPrime export reports are accepted.</p></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Company / report</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Records</th><th className="px-5 py-3">Time</th><th className="px-5 py-3">Preview</th></tr></thead><tbody className="divide-y divide-slate-100">{runs.length === 0 && <tr><td colSpan="5" className="px-5 py-6 text-slate-500">No synchronization history available.</td></tr>}{runs.map((run) => <tr key={run._id}><td className="px-5 py-3"><div className="font-medium text-slate-900">{run.companyName}</div><div className="text-xs text-slate-500">{pretty(run.reportKey)}</div></td><td className="px-5 py-3"><span className={`inline-flex items-center gap-1 ${run.status === 'SUCCESS' ? 'text-emerald-700' : 'text-red-700'}`}>{run.status === 'SUCCESS' ? <CheckCircle2 size={14}/> : <XCircle size={14}/>} {run.status}</span></td><td className="px-5 py-3">{run.recordCount}</td><td className="px-5 py-3 text-slate-500">{new Date(run.syncedAt).toLocaleString()}</td><td className="px-5 py-3"><button disabled={busy === run._id || !run.payloadHash} onClick={() => openPayload(run)} className="text-sm font-medium text-blue-700 hover:underline">View XML</button></td></tr>)}</tbody></table></div>
    </section>

    {selected?.approval && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-xl rounded-xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><h3 className="text-lg font-semibold">Review report request</h3><button onClick={() => setSelected(null)} className="text-slate-500 hover:text-slate-900">Close</button></div><p className="mt-3 text-sm font-medium">{selected.approval.title}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{selected.approval.summary}</p><label className="mt-4 block text-sm font-medium text-slate-700">Review comment (optional)</label><textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-500"/><div className="mt-4 flex flex-wrap justify-end gap-2"><button onClick={() => review(selected.approval, 'REJECTED')} disabled={Boolean(busy)} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 disabled:opacity-50">Reject</button><button onClick={() => review(selected.approval, 'APPROVED')} disabled={Boolean(busy)} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Approve review</button></div><p className="mt-3 text-xs text-slate-500">This records a review decision only. It does not write to TallyPrime.</p></div></div>}
    {selected?.run && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-4xl rounded-xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between gap-3"><div><h3 className="text-lg font-semibold">{pretty(selected.run.reportKey)} · XML preview</h3><p className="text-xs text-slate-500">{selected.run.companyName}</p></div><button onClick={() => setSelected(null)} className="text-slate-500 hover:text-slate-900">Close</button></div><pre className="mt-4 max-h-[65vh] overflow-auto rounded-lg bg-slate-950 p-4 text-xs leading-5 text-slate-100">{selected.payload?.content || JSON.stringify(selected.payload, null, 2)}</pre></div></div>}
  </div>;
}

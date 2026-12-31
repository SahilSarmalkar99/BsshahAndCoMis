import { useRef, useState } from "react";
import { FileText, UploadCloud, Download, X, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";
import api from "../services/api";

const MAX_SIZE = 25 * 1024 * 1024;
const formatSize = bytes => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

export default function WordToPdfPage() {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [results, setResults] = useState([]);

  const addFiles = candidates => {
    setError(""); setResults([]);
    const accepted = [];
    for (const file of Array.from(candidates || [])) {
      const ext = file.name.split(".").pop().toLowerCase();
      if (!["doc", "docx"].includes(ext)) { setError(`${file.name}: only .doc and .docx files are supported.`); continue; }
      if (file.size > MAX_SIZE) { setError(`${file.name}: file size exceeds 25 MB.`); continue; }
      accepted.push(file);
    }
    setFiles(prev => [...prev, ...accepted.filter(f => !prev.some(p => p.name === f.name && p.size === f.size))]);
  };

  const downloadBlob = (blob, name) => {
    const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${name.replace(/\.(docx?)$/i, "")}.pdf`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const convertAll = async () => {
    if (!files.length || busy) return;
    setBusy(true); setError(""); setResults([]);
    const completed = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i]; setProgress(`Converting ${i + 1} of ${files.length}: ${file.name}`);
      try {
        const data = new FormData(); data.append("document", file);
        const response = await api.post("/documents/word-to-pdf", data, { responseType: "blob", headers: { "Content-Type": "multipart/form-data" }, timeout: 130000 });
        if (!response.data || response.data.size < 100 || response.data.type?.includes("json")) throw new Error("The conversion service returned an invalid PDF.");
        downloadBlob(response.data, file.name); completed.push({ name: file.name, status: "success", message: "PDF downloaded" });
      } catch (err) {
        let message = err.message || "Conversion failed.";
        if (err.response?.data instanceof Blob) { try { message = JSON.parse(await err.response.data.text()).message || message; } catch {} }
        completed.push({ name: file.name, status: "failed", message: `${message} Fallback: open the file in Microsoft Word or LibreOffice and use Save As / Export to PDF.` });
      }
      setResults([...completed]);
    }
    setProgress(""); setBusy(false);
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="mb-2 flex items-center gap-2 text-sm text-slate-500"><FileText size={16}/> Documents <span>/</span> PDF tools</div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">Word to PDF Converter</h1><p className="mt-1 max-w-2xl text-sm text-slate-500">Upload multiple Word documents together. They are converted in sequence and each PDF is downloaded separately.</p></div><div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700"><ShieldCheck size={15}/> Private server-side conversion</div></div>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }} onClick={() => inputRef.current?.click()} className={`cursor-pointer rounded-2xl border-2 border-dashed px-5 py-12 text-center transition ${dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-blue-400"}`}>
        <input ref={inputRef} type="file" multiple accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={e => { addFiles(e.target.files); e.target.value = ""; }}/>
        <UploadCloud size={30} className="mx-auto mb-3 text-blue-600"/><p className="font-semibold text-slate-800">Drop all your Word files here</p><p className="mt-1 text-sm text-slate-500">or browse and select multiple files</p><p className="mt-3 text-xs text-slate-400">DOC and DOCX · Maximum 25 MB per file</p>
      </div>
      {!!files.length && <div className="mt-5 space-y-2"><div className="flex items-center justify-between"><h2 className="font-semibold text-slate-800">Conversion queue ({files.length})</h2><button className="text-sm text-rose-600" disabled={busy} onClick={() => { setFiles([]); setResults([]); }}>Clear all</button></div>{files.map((file, i) => <div key={`${file.name}-${file.size}-${i}`} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"><FileText className="text-blue-600" size={20}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file.name}</p><p className="text-xs text-slate-500">{formatSize(file.size)}</p></div><button disabled={busy} aria-label={`Remove ${file.name}`} onClick={() => setFiles(prev => prev.filter((_, index) => index !== i))} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={17}/></button></div>)}</div>}
      {progress && <p className="mt-4 text-sm font-medium text-blue-700">{progress}</p>}
      {error && <div role="alert" className="mt-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle size={17}/>{error}</div>}
      {!!results.length && <div className="mt-5 space-y-2"><h3 className="font-semibold text-slate-800">Results</h3>{results.map((r, i) => <div key={i} className={`rounded-xl border p-3 text-sm ${r.status === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}><div className="flex items-center gap-2 font-semibold">{r.status === "success" ? <CheckCircle2 size={16}/> : <AlertCircle size={16}/>} {r.name}</div><p className="mt-1">{r.message}</p></div>)}</div>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5"><p className="text-xs text-slate-500">If a file fails, the remaining queue continues. Failed files are listed with a manual export fallback.</p><button type="button" disabled={!files.length || busy} onClick={convertAll} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"/> : <Download size={17}/>} {busy ? "Processing queue…" : "Convert all & Download PDFs"}</button></div>
    </section>
  </div>;
}

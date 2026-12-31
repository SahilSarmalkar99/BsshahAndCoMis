import { useRef, useState } from "react";
import { FileText, File, UploadCloud, Download, X, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";
import api from "../services/api";

const MAX_SIZE = 25 * 1024 * 1024;
const formatSize = bytes => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

export default function WordToPdfPage() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [files, setFiles] = useState([]);
  const [batchResults, setBatchResults] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const chooseFile = candidate => {
    setError(""); setSuccess("");
    if (!candidate) return;
    const ext = candidate.name.split(".").pop().toLowerCase();
    if (!["doc", "docx"].includes(ext)) return setError("Please select a Microsoft Word .doc or .docx file.");
    if (candidate.size > MAX_SIZE) return setError("File size must be 25 MB or less.");
    setFile(candidate); setFiles([candidate]);
  };

  const chooseFiles = candidates => {
    setError(""); setSuccess(""); setBatchResults([]);
    const accepted = [];
    const rejected = [];
    Array.from(candidates || []).forEach(candidate => {
      const ext = candidate.name.split(".").pop().toLowerCase();
      if (!["doc", "docx"].includes(ext)) rejected.push(`${candidate.name}: unsupported format`);
      else if (candidate.size > MAX_SIZE) rejected.push(`${candidate.name}: exceeds 25 MB`);
      else accepted.push(candidate);
    });
    if (accepted.length) { setFiles(accepted); setFile(accepted[0]); }
    if (rejected.length) setError(rejected.join(" · "));
  };

  const convertBatch = async () => {
    if (!files.length || busy) return;
    setBusy(true); setError(""); setSuccess(""); setBatchResults([]);
    const results = [];
    for (const item of files) {
      try {
        const data = new FormData(); data.append("document", item);
        const response = await api.post("/documents/word-to-pdf", data, {
          responseType: "blob", headers: { "Content-Type": "multipart/form-data" }, timeout: 130000
        });
        const blob = new Blob([response.data], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url; anchor.download = `${item.name.replace(/\\.(docx?)$/i, "")}.pdf`;
        document.body.appendChild(anchor); anchor.click(); anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        results.push({ name: item.name, ok: true, message: "Converted and downloaded" });
      } catch (err) {
        let message = err.response?.data?.message || err.message || "Conversion failed";
        if (err.response?.data instanceof Blob) {
          try { const payload = JSON.parse(await err.response.data.text()); message = payload.message || message; } catch {}
        }
        results.push({ name: item.name, ok: false, message });
      }
      setBatchResults([...results]);
    }
    const failed = results.filter(result => !result.ok).length;
    setSuccess(`${results.length - failed} of ${results.length} Word files converted. ${failed ? `${failed} failed; other files were still processed.` : "All files completed."}`);
    setBusy(false);
  };

  const convert = async () => {
    if (!file || busy) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const data = new FormData();
      data.append("document", file);
      const response = await api.post("/documents/word-to-pdf", data, {
        responseType: "blob",
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 130000
      });
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${file.name.replace(/\.(docx?)$/i, "")}.pdf`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      URL.revokeObjectURL(url);
      setSuccess("Your PDF has been generated and downloaded with the original Word page layout.");
    } catch (err) {
      let message = err.response?.data?.message || err.message || "Unable to convert this document.";
      if (err.response?.data instanceof Blob) {
        try { const payload = JSON.parse(await err.response.data.text()); message = payload.message || message; } catch {}
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="mb-2 flex items-center gap-2 text-sm text-slate-500"><FileText size={16}/> Documents <span>/</span> PDF tools</div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Word to PDF Converter</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">Convert Word documents into professional PDFs while preserving their original page layout, typography, tables, headers, footers and images.</p>
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700"><ShieldCheck size={15}/> Private server-side conversion</div>
    </div>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-700"><UploadCloud size={22}/></div>
          <div><h2 className="font-semibold text-slate-900">Upload Word documents</h2><p className="text-sm text-slate-500">Select one document or import multiple files for batch conversion.</p></div>
        </div>
        <div
          onDragOver={event => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); chooseFiles(event.dataTransfer.files); }}
          onClick={() => !file && inputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed px-5 py-12 text-center transition ${dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40"} ${file ? "cursor-default" : "cursor-pointer"}`}
        >
          <input ref={inputRef} type="file" multiple accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={event => chooseFiles(event.target.files)}/>
          {file ? <div className="mx-auto flex max-w-lg items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left">
            <div className="rounded-lg bg-blue-50 p-3 text-blue-700"><File size={22}/></div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{file.name}</p><p className="mt-1 text-xs text-slate-500">{formatSize(file.size)} · Word document</p></div>
            <button type="button" aria-label="Remove file" onClick={event => { event.stopPropagation(); setFile(null); setFiles([]); setSuccess(""); setError(""); if(inputRef.current) inputRef.current.value=""; }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18}/></button>
          </div> : <>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-blue-600 shadow-sm"><UploadCloud size={27}/></div>
            <p className="font-semibold text-slate-800">Drag and drop Word documents here</p>
            <p className="mt-1 text-sm text-slate-500">or <span className="font-semibold text-blue-700">browse files</span></p>
            <p className="mt-4 text-xs text-slate-400">DOC and DOCX · Multiple files · Maximum 25 MB each</p>
          </>}
        </div>

        {files.length > 1 && <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">{files.length} Word documents queued for conversion. Each successful PDF downloads separately.</div>}
        {batchResults.length > 0 && <div className="mt-3 space-y-2">{batchResults.map(result => <div key={result.name} className={`flex items-start gap-2 rounded-lg p-2 text-xs ${result.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}><span>{result.ok ? "✓" : "!"}</span><span className="min-w-0 flex-1"><b>{result.name}</b> — {result.message}</span></div>)}</div>}
        {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle size={17} className="mt-0.5 shrink-0"/><span>{error}</span></div>}
        {success && <div role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"><CheckCircle2 size={17} className="mt-0.5 shrink-0"/><span>{success}</span></div>}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <p className="text-xs text-slate-500">Original Word page setup is retained; no manual reformatting is applied.</p>
          <button type="button" disabled={!files.length || busy} onClick={files.length > 1 ? convertBatch : convert} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"/> : <Download size={17}/>}
            {busy ? "Converting documents…" : files.length > 1 ? `Convert & Download ${files.length} PDFs` : "Convert & Download PDF"}
          </button>
        </div>
      </section>

      <aside className="space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Formatting preserved</h2>
          <p className="mt-1 text-sm text-slate-500">The converter uses a document rendering engine instead of rebuilding the document as plain text.</p>
          <ul className="mt-4 space-y-3 text-sm text-slate-700">
            {["Letterheads, logos and images","Fonts, bold, italics and underlining","Tables, borders and paragraph spacing","Page size, margins and page breaks","Headers, footers and page numbering"].map(item => <li key={item} className="flex items-start gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600"/>{item}</li>)}
          </ul>
        </section>
        <section className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5">
          <h3 className="text-sm font-semibold text-blue-900">About your document</h3>
          <p className="mt-2 text-sm leading-6 text-blue-800">The uploaded invoice annexure will retain its letterhead, centered client and invoice headings, detailed A–L work descriptions, continuation page and footer layout.</p>
        </section>
      </aside>
    </div>
  </div>;
}

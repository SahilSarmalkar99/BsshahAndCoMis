import { useMemo, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import { FilePlus2, FileText, ArrowDown, ArrowUp, Trash2, Download, Combine, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { can } from "../utils/modules";
import { saveMergedBillingPdf } from "../utils/billingPdfStore";

const TYPES = ["Invoice", "Annexure", "Explanation", "Supporting Document", "Other"];
const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const formatSize = (bytes) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

export default function ClientPdfPackPage() {
  const { user } = useAuth();
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const totalSize = useMemo(() => items.reduce((sum, item) => sum + item.file.size, 0), [items]);
  const move = (index, direction) => setItems(current => {
    const next = [...current], target = index + direction;
    if (target < 0 || target >= next.length) return current;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });

  const addFiles = (event) => {
    const files = Array.from(event.target.files || []);
    setError(""); setSuccess("");
    const valid = files.filter(file => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    const invalid = files.filter(file => !valid.includes(file));
    if (invalid.length) setError(`${invalid.map(file => file.name).join(", ")} ${invalid.length === 1 ? "is" : "are"} not PDF files and ${invalid.length === 1 ? "was" : "were"} skipped.`);
    setItems(current => [...current, ...valid.map((file, index) => ({
      id: makeId(), file, type: current.length === 0 && index === 0 ? "Invoice" : "Supporting Document"
    }))]);
    event.target.value = "";
  };

  const updateType = (id, type) => setItems(current => current.map(item => item.id === id ? { ...item, type } : item));
  const remove = (id) => { setItems(current => current.filter(item => item.id !== id)); setSuccess(""); };

  const merge = async () => {
    if (!can(user, "billing", "read")) { setError("You do not have permission to use the Client PDF Pack."); return; }
    if (items.length < 2) { setError("Add at least two PDF documents to merge."); return; }
    setBusy(true); setError(""); setSuccess("");
    try {
      const output = await PDFDocument.create();
      output.setTitle("Client Document Pack");
      output.setAuthor("B. S. Shah & Co. MIS");
      for (const item of items) {
        const bytes = await item.file.arrayBuffer();
        const source = await PDFDocument.load(bytes, { ignoreEncryption: false });
        const pages = await output.copyPages(source, source.getPageIndices());
        pages.forEach(page => output.addPage(page));
      }
      const merged = await output.save();
      const blob = new Blob([merged], { type: "application/pdf" });
      const mergedName = `Client_Document_Pack_${new Date().toISOString().slice(0,10)}.pdf`;
      await saveMergedBillingPdf({
        name: mergedName,
        blob,
        documentCount: items.length
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = mergedName;
      document.body.appendChild(link); link.click(); link.remove();
      URL.revokeObjectURL(url);
      setSuccess(`Successfully merged ${items.length} PDFs. The pack was downloaded and saved in Billing PDF Generation for combined download.`);
    } catch (err) {
      setError(err?.message?.toLowerCase().includes("encrypted")
        ? "One of the PDFs is password-protected. Remove its password protection and try again."
        : `Unable to merge these PDFs. Check that each file is a valid, uncorrupted PDF. ${err?.message || ""}`);
    } finally { setBusy(false); }
  };

  if (!can(user, "billing", "read")) return <div className="empty-state"><h3>Access restricted</h3><p>Billing permission is required to create client PDF packs.</p></div>;

  return <div className="page-enter client-pdf-pack-page">
    <div className="page-heading"><div><div className="eyebrow dark"><span/>FINANCE</div><h1>Client PDF Pack</h1><p>Combine the invoice, annexures, explanations and supporting documents into one PDF for the client.</p></div></div>
    <div className="client-pdf-intro">
      <div className="client-pdf-intro-icon"><Combine size={22}/></div>
      <div><strong>Prepare one organised client document</strong><p>Add the PDFs, set their document type, arrange the order, then merge and download a single file.</p></div>
    </div>
    <section className="client-pdf-panel">
      <div className="client-pdf-panel-head"><div><h2>Documents to merge</h2><p>Recommended order: Invoice → Annexure → Explanation → Supporting documents.</p></div><span className="client-pdf-count">{items.length} FILES</span></div>
      <div className="client-pdf-upload" onClick={() => inputRef.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); addFiles({ target: { files: event.dataTransfer.files, value: "" } }); }}>
        <div className="client-pdf-upload-icon"><FilePlus2 size={22}/></div>
        <strong>Click to add PDF documents or drag and drop here</strong>
        <span>PDF files only · You can add multiple files</span>
        <button type="button" className="secondary-button" onClick={event => { event.stopPropagation(); inputRef.current?.click(); }}>Browse PDFs</button>
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={addFiles}/>
      </div>
      {error && <div className="client-pdf-alert error"><AlertCircle size={16}/><span>{error}</span></div>}
      {success && <div className="client-pdf-alert success"><CheckCircle2 size={16}/><span>{success}</span></div>}
      {items.length > 0 ? <div className="client-pdf-list">
        <div className="client-pdf-list-head"><span>DOCUMENT</span><span>TYPE</span><span>SIZE</span><span>ORDER / ACTIONS</span></div>
        {items.map((item,index) => <div className="client-pdf-row" key={item.id}>
          <div className="client-pdf-file"><span className="client-pdf-file-icon"><FileText size={18}/></span><div><strong>{item.file.name}</strong><small>{formatSize(item.file.size)}</small></div></div>
          <div><select aria-label={`Document type for ${item.file.name}`} value={item.type} onChange={event => updateType(item.id,event.target.value)}>{TYPES.map(type => <option key={type}>{type}</option>)}</select></div>
          <div className="client-pdf-size">{formatSize(item.file.size)}</div>
          <div className="client-pdf-actions"><span className="client-pdf-order">#{index+1}</span><button type="button" disabled={index===0} onClick={()=>move(index,-1)} title="Move up"><ArrowUp size={15}/></button><button type="button" disabled={index===items.length-1} onClick={()=>move(index,1)} title="Move down"><ArrowDown size={15}/></button><button type="button" className="remove" onClick={()=>remove(item.id)} title="Remove PDF"><Trash2 size={15}/></button></div>
        </div>)}
      </div> : <div className="client-pdf-empty"><FileText size={25}/><strong>No PDFs added yet</strong><span>Add an invoice and the documents you want to send with it.</span></div>}
      <div className="client-pdf-footer"><div><strong>{items.length} documents</strong><span>{formatSize(totalSize)} total · Merge follows the order above</span></div><button type="button" className="primary-button" disabled={busy || items.length < 2} onClick={merge}>{busy ? "Merging PDFs…" : <><Combine size={16}/> Merge & Download PDF</>}</button></div>
    </section>
    <p className="client-pdf-privacy">Privacy: PDFs are processed locally in this browser and are not uploaded to the MIS server. Password-protected or damaged PDFs may not merge.</p>
  </div>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import LoadingSpinner from "../components/LoadingSpinner";
import { useParams } from "react-router-dom";
import { Download, RefreshCw, Search, CalendarDays, FileSpreadsheet, AlertCircle } from "lucide-react";
import api from "../services/api";
import PaginatedTable from "../components/PaginatedTable";

const currency = value => Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateLabel = value => {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
function downloadWorkbook(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function ReportsPage() {
  const { reportKey } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [clientId, setClientId] = useState("");
  const [status, setStatus] = useState("ALL");
  const [reportReady, setReportReady] = useState(false);
  const [exporting, setExporting] = useState(false);
  const lastAppliedFilters = useRef(JSON.stringify(["", "", "", "", "", "ALL"]));

  const exportExcel = async () => {
    if (!report) return;
    setExporting(true);
    try {
      const params = {
        fromDate: fromDate || undefined, toDate: toDate || undefined,
        employeeId: employeeId || undefined, clientId: clientId || undefined,
        status, search: search.trim() || undefined
      };
      const { data } = await api.get(`/reports/${reportKey}/export`, { params, responseType: "blob" });
      const filename = `${reportKey}-${new Date().toISOString().slice(0,10)}.xlsx`;
      downloadWorkbook(data, filename);
    } catch (err) {
      setError("Unable to export this report. Please refresh and try again.");
    } finally { setExporting(false); }
  };

  const load = async () => {
    setLoading(true); setError("");
    try {
      const { data } = await api.get(`/reports/${reportKey}`, {
        params: { fromDate: fromDate || undefined, toDate: toDate || undefined, employeeId: employeeId || undefined, clientId: clientId || undefined, status, search: search.trim() || undefined }
      });
      setReport(data.data);
    } catch (err) {
      setReport(null);
      setError(err.response?.data?.message || "Unable to load this report.");
    } finally { setLoading(false); }
  };
  useEffect(() => {
    let active = true;
    setSearch(""); setFromDate(""); setToDate(""); setEmployeeId(""); setClientId(""); setStatus("ALL");
    lastAppliedFilters.current = JSON.stringify(["", "", "", "", "", "ALL"]);
    setReport(null); setError(""); setLoading(true); setReportReady(false);
    api.get(`/reports/${reportKey}`)
      .then(({ data }) => { if (active) { setReport(data.data); setReportReady(true); } })
      .catch(err => { if (active) { setReport(null); setReportReady(false); setError(err.response?.data?.message || "Unable to load this report."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reportKey]);

  // Filters apply automatically as soon as a value changes. A short debounce
  // prevents a request for every keystroke while keeping the report responsive.
  useEffect(() => {
    if (!reportReady || !report) return;
    const signature = JSON.stringify([fromDate, toDate, employeeId, clientId, status, search]);
    if (signature === lastAppliedFilters.current) return;
    const timer = window.setTimeout(() => {
      lastAppliedFilters.current = signature;
      load();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [reportReady, fromDate, toDate, employeeId, clientId, status, search]);
  const columns = report?.columns || [];
  const rows = report?.rows || [];
  const filters = report?.filters || { employees: [], clients: [] };
  const totalAmount = useMemo(() => rows.reduce((sum, row) => sum + Number(row.amount ?? row.netAmount ?? row.totalAmount ?? row.totalExpense ?? row.invoiceAmount ?? row.feeAmount ?? 0), 0), [rows]);
  const totalHours = useMemo(() => rows.reduce((sum, row) => sum + Number(row.totalHours ?? row.hours ?? 0), 0), [rows]);

  return <div className="page-enter reports-page">
    <div className="page-heading">
      <div>
        <div className="eyebrow dark"><span/> REPORTS / MIS REPORTING</div>
        <h1>{report?.title || "Reports"}</h1>
        <p>{report?.description || "View and export operational, assignment, attendance and finance reports."}</p>
      </div>
      <button className="secondary-button reports-export" disabled={!report || exporting} onClick={exportExcel}>
        <Download size={16}/> {exporting ? "Preparing Excel…" : "Export for Excel"}
      </button>
    </div>

    <div className="reports-toolbar">
      <div className="search-box reports-search"><Search size={16}/><input placeholder="Search within this report…" value={search} onChange={e => setSearch(e.target.value)}/></div>
      <div className="reports-filter-group">
        <label><CalendarDays size={14}/><input aria-label="From date" type="date" value={fromDate} onChange={e => setFromDate(e.target.value)}/></label>
        <label><span>To</span><input aria-label="To date" type="date" value={toDate} onChange={e => setToDate(e.target.value)}/></label>
        {filters.employees?.length > 0 && <select aria-label="Filter by employee" value={employeeId} onChange={e => setEmployeeId(e.target.value)}><option value="">All employees</option>{filters.employees.map(item => <option key={item.id} value={item.id}>{item.name}{item.code ? ` · ${item.code}` : ""}</option>)}</select>}
        {filters.clients?.length > 0 && <select aria-label="Filter by client" value={clientId} onChange={e => setClientId(e.target.value)}><option value="">All clients</option>{filters.clients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
        <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></select>
        <button className="icon-button" onClick={load} title="Refresh report"><RefreshCw size={16}/></button>
        {reportKey === "sales-register-clientwise" && <button className="secondary-button" onClick={() => { setFromDate(""); setToDate(""); setClientId(""); setStatus("ALL"); setSearch(""); }} title="Clear all report filters">Clear filters</button>}
      </div>
    </div>
    <div className="reports-filter-hint"><span className="reports-live-dot"/> Filters apply automatically when changed.</div>

    {error && <div className="error-message reports-error"><AlertCircle size={16}/>{error}</div>}
    <div className="reports-summary">
      <div className="reports-summary-card"><span>Records</span><strong>{loading ? "—" : report?.totalRecords ?? 0}</strong></div>
      <div className="reports-summary-card"><span>{columns.some(c => ["amount","netAmount","totalAmount","totalExpense","invoiceAmount","feeAmount"].includes(c.key)) ? "Displayed Amount" : "Report Status"}</span><strong>{loading ? "—" : columns.some(c => ["amount","netAmount","totalAmount","totalExpense","invoiceAmount","feeAmount"].includes(c.key)) ? `₹${currency(totalAmount)}` : error ? "Unavailable" : "Ready"}</strong></div>
      <div className="reports-summary-card"><span>Recorded Hours</span><strong>{loading ? "—" : totalHours.toFixed(2)}</strong></div>
    </div>

    <div className="reports-table-wrap">
      {loading ? <div className="reports-empty"><LoadingSpinner size="lg" label="Loading report…"/><span>Retrieving records from the MIS database.</span></div>
      : !report ? <div className="reports-empty"><AlertCircle size={25}/><strong>Report could not be loaded</strong><span>Check your access permissions or try refreshing.</span></div>
      : !rows.length ? <div className="reports-empty"><FileSpreadsheet size={25}/><strong>No records found</strong><span>Try changing the date range or filters.</span></div>
      : <PaginatedTable className="reports-table" scrollMaxHeight="min(56vh, 560px)">
        <thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row._id || `${index}-${row.referenceNo || row.employee || row.client || ""}`}>
          {columns.map(column => <td key={column.key} className={["amount","netAmount","totalAmount","totalExpense","invoiceAmount","feeAmount","pocketExpense","ope","taxableAmount","outOfPocketExpense","tdsAmount","gst","sgst","cgst","igst","commonExpenses","allocatedToCustomer","cashAmount","chequeAmount","debit","credit","closing"].includes(column.key) ? "reports-number-cell" : ""}>
            {column.type === "date" ? dateLabel(row[column.key]) :
              typeof row[column.key] === "number" && ["amount","netAmount","totalAmount","totalExpense","invoiceAmount","feeAmount","pocketExpense","ope","taxableAmount","outOfPocketExpense","tdsAmount","gst","sgst","cgst","igst","commonExpenses","allocatedToCustomer","cashAmount","chequeAmount","debit","credit","closing"].includes(column.key) ? `₹${currency(row[column.key])}` :
              row[column.key] === null || row[column.key] === undefined || row[column.key] === "" ? "—" : String(row[column.key])}
          </td>)}
        </tr>)}</tbody>
      </PaginatedTable>}
    </div>
    {reportKey === "attendance-summary-employeewise" && <p className="reports-note"><AlertCircle size={14}/> This report counts days with submitted daily timesheets. It is not a biometric attendance register or leave-adjusted attendance calculation.</p>}
  </div>;
}

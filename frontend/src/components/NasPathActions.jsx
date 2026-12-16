import { useState } from "react";
import { Copy, ExternalLink, Check } from "lucide-react";

function toFileUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const normalized = raw.replace(/\\/g, "/");
  // A UNC path (\\server\share\file) maps to file://server/share/file.
  return normalized.startsWith("//")
    ? `file:${normalized}`
    : `file:///${normalized.replace(/^\/+/, "")}`;
}

export default function NasPathActions({ path, compact = false }) {
  const [copied, setCopied] = useState(false);
  if (!path) return <span>—</span>;

  const copyPath = async () => {
    const value = String(path);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const input = document.createElement("textarea");
        input.value = value;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(input);
        if (!ok) throw new Error("Clipboard unavailable");
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // The visible selectable path remains available if clipboard access is blocked.
      setCopied(false);
    }
  };

  const openPath = () => {
    const url = toFileUrl(path);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className={`flex min-w-0 flex-col gap-1 ${compact ? "text-xs" : "text-sm"}`}>
      <code className="block max-w-full select-text break-all rounded bg-slate-50 px-2 py-1 text-slate-700">
        {String(path)}
      </code>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={openPath} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100" title="Attempt to open the NAS file">
          <ExternalLink size={13}/> Open
        </button>
        <button type="button" onClick={copyPath} className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100" title="Copy the full NAS path">
          {copied ? <Check size={13}/> : <Copy size={13}/>}
          {copied ? "Copied" : "Copy path"}
        </button>
      </div>
    </div>
  );
}

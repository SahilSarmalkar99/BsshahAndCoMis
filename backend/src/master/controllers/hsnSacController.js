const multer = require("multer");
const XLSX = require("xlsx");
const pdfParse = require("pdf-parse");
const Model = require("../models/hsnSacSchema");
const createMasterController = require("./masterControllerFactory");
const base = createMasterController(Model, "HsnSac");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });

function normalizeRow(row) {
  const normalized = {};
  for (const [key, value] of Object.entries(row)) {
    const k = String(key).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (["code", "hsn", "sac", "hsnsac", "hsnsaccode", "tariffcode"].includes(k)) normalized.code = String(value ?? "").trim();
    if (["description", "desc", "service", "particulars", "itemdescription"].includes(k)) normalized.description = String(value ?? "").trim();
    if (["codetype", "type"].includes(k)) normalized.codeType = String(value ?? "").toUpperCase().includes("SAC") ? "SAC" : "HSN";
    if (["gstrate", "gst", "rate", "taxrate", "gstpercent"].includes(k)) normalized.gstRate = Number(String(value).replace("%", ""));
    if (["withinstaterate", "intrastaterate"].includes(k)) normalized.withinStateRate = Number(String(value).replace("%", ""));
    if (["outsidestaterate", "interstaterate", "igstrate"].includes(k)) normalized.outsideStateRate = Number(String(value).replace("%", ""));
  }
  if (normalized.gstRate == null || Number.isNaN(normalized.gstRate)) {
    normalized.gstRate = normalized.withinStateRate ?? normalized.outsideStateRate;
  }
  if (!normalized.codeType) normalized.codeType = "HSN";
  if (normalized.withinStateRate == null) normalized.withinStateRate = normalized.gstRate || 0;
  if (normalized.outsideStateRate == null) normalized.outsideStateRate = normalized.gstRate || 0;
  return normalized;
}

async function importFile(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Choose an Excel or PDF file to import." });
    const ext = req.file.originalname.toLowerCase().split(".").pop();
    let rows = [];
    if (["xlsx", "xls", "csv"].includes(ext)) {
      const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json(sheet, { defval: "" }).map(normalizeRow);
    } else if (ext === "pdf") {
      const parsed = await pdfParse(req.file.buffer);
      rows = parsed.text.split(/\r?\n/).map(line => {
        const match = line.match(/^\s*(\d{4,8})\s+(.+?)\s+(\d{1,2}(?:\.\d+)?)\s*%?\s*$/);
        return match ? { code: match[1], description: match[2].trim(), codeType: match[1].length <= 6 ? "SAC" : "HSN", gstRate: Number(match[3]) } : null;
      }).filter(Boolean).map(normalizeRow);
    } else return res.status(400).json({ success: false, message: "Supported formats: .xlsx, .xls, .csv and text-based .pdf." });

    const valid = rows.filter(r => r.code && r.description && Number.isFinite(r.gstRate) && r.gstRate >= 0 && r.gstRate <= 100);
    if (!valid.length) return res.status(422).json({ success: false, message: "No usable rows found. Include columns for Code, Description, GST Rate and preferably Code Type (HSN/SAC). PDF rows must contain code, description and rate." });
    let inserted = 0, updated = 0;
    for (const row of valid) {
      const result = await Model.updateOne({ code: row.code }, { $set: { ...row, status: "ACTIVE" } }, { upsert: true, runValidators: true });
      if (result.upsertedCount) inserted++; else updated++;
    }
    return res.json({ success: true, message: `Import complete: ${inserted} added, ${updated} updated.`, inserted, updated, skipped: rows.length - valid.length });
  } catch (error) { return next(error); }
}

module.exports = { ...base, upload, importFile };

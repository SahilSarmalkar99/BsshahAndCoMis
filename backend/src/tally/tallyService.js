const DEFAULT_REPORTS = {
  dayBook: "Day Book",
  ledger: "Ledger Vouchers",
  debtors: "Bills Receivable",
  creditors: "Bills Payable",
  cashFlow: "Cash Flow",
  gstr3b: "GSTR-3B",
  mis: "Balance Sheet"
};

function escapeXml(value = "") {
  return String(value).replace(/[<>&'\"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[char]));
}

function tallyDate(value) { return value ? String(value).replace(/-/g, "") : ""; }

function buildExportRequest(reportName, { company, fromDate, toDate, format = "XML", requestType = "Data", collectionType = "", fetchFields = [] } = {}) {
  const variables = [
    company ? `<SVCURRENTCOMPANY>${escapeXml(company)}</SVCURRENTCOMPANY>` : "",
    fromDate ? `<SVFROMDATE TYPE="Date">${escapeXml(tallyDate(fromDate))}</SVFROMDATE>` : "",
    toDate ? `<SVTODATE TYPE="Date">${escapeXml(tallyDate(toDate))}</SVTODATE>` : "",
    `<SVEXPORTFORMAT>$$SysName:${escapeXml(format)}</SVEXPORTFORMAT>`
  ].filter(Boolean).join("");
  const tdl = collectionType
    ? `<TDL><TDLMESSAGE><COLLECTION NAME="${escapeXml(reportName)}" ISMODIFY="No" ISFIXED="No"><TYPE>${escapeXml(collectionType)}</TYPE>${fetchFields.map(field => `<FETCH>${escapeXml(field)}</FETCH>`).join("")}</COLLECTION></TDLMESSAGE></TDL>`
    : "";
  const tallyRequest = collectionType ? "Export" : (requestType === "Collection" ? "Export" : "Export");
  const type = collectionType ? "Collection" : requestType;
  return `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>${tallyRequest}</TALLYREQUEST><TYPE>${escapeXml(type)}</TYPE><ID>${escapeXml(reportName)}</ID></HEADER><BODY><DESC><STATICVARIABLES>${variables}</STATICVARIABLES>${tdl}</DESC></BODY></ENVELOPE>`;
}

function extractTagCount(xml) {
  const matches = xml.match(/<(VOUCHER|LEDGER|ALLLEDGERENTRIES\.LIST|ALLINVENTORYENTRIES\.LIST)(?:\s|>)/gi) || [];
  return matches.length;
}

async function requestTally(reportName, options = {}) {
  const TallySettings = require("./models/TallySettings");
  const savedSettings = await TallySettings.findOne({ key: "default" }).select("tallyUrl companyName").lean().catch(() => null);
  const endpoint = savedSettings?.tallyUrl || process.env.TALLY_HTTP_URL || "http://127.0.0.1:9000";
  const timeoutMs = Number(process.env.TALLY_HTTP_TIMEOUT_MS || 20000);
  const body = buildExportRequest(reportName, { ...options, company: options.company || savedSettings?.companyName });
  if (String(process.env.TALLY_AGENT_MODE || "false").toLowerCase() === "true") {
    const xml = await requestViaAgent(body);
    if (!xml || !xml.trim()) throw new Error("TallyPrime connector returned an empty response.");
    if (/<LINEERROR>|<ERROR>/i.test(xml)) {
      const lineError = xml.match(/<(?:LINEERROR|ERROR)>([\s\S]*?)<\/(?:LINEERROR|ERROR)>/i)?.[1];
      if (lineError) throw new Error(lineError.replace(/<[^>]+>/g, "").trim());
    }
    return { xml, recordCount: extractTagCount(xml), endpoint: "Windows TallyPrime connector" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/xml; charset=utf-8", Accept: "text/xml" },
      body,
      signal: controller.signal
    });
    const xml = await response.text();
    if (!response.ok) throw new Error(`TallyPrime returned HTTP ${response.status}: ${xml.slice(0, 300)}`);
    if (!xml.trim()) throw new Error("TallyPrime returned an empty response. Check the company and report configuration.");
    if (/<LINEERROR>|<ERROR>/i.test(xml)) {
      const lineError = xml.match(/<(?:LINEERROR|ERROR)>([\s\S]*?)<\/(?:LINEERROR|ERROR)>/i)?.[1];
      if (lineError) throw new Error(lineError.replace(/<[^>]+>/g, "").trim());
    }
    return { xml, recordCount: extractTagCount(xml), endpoint };
  } catch (error) {
    if (error.name === "AbortError") throw new Error(`TallyPrime connection timed out after ${timeoutMs}ms.`);
    if (error.cause?.code === "ECONNREFUSED" || /fetch failed/i.test(error.message)) {
      throw new Error(`Cannot reach TallyPrime at ${endpoint}. Confirm TallyPrime is running and its HTTP server is enabled on the connector machine.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}


function decodeXml(value = "") {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractNames(xml, tagNames) {
  const names = new Set();
  const add = (value) => {
    const clean = decodeXml(String(value || "").replace(/<[^>]*>/g, "").trim());
    if (clean) names.add(clean);
  };

  for (const tag of tagNames) {
    // The double escapes are essential: this is a RegExp built from a string.
    const elementRegex = new RegExp(
      `<${tag}\\b([^>]*)>([\\s\\S]*?)<\\/${tag}>`,
      "gi"
    );

    for (const match of xml.matchAll(elementRegex)) {
      const attributes = match[1] || "";
      const nameAttribute = attributes.match(/\\bNAME\\s*=\\s*["']([^"']+)["']/i);
      const nameElement = match[2].match(/<NAME(?:\\s[^>]*)?>([\\s\\S]*?)<\\/NAME>/i);
      if (nameAttribute) add(nameAttribute[1]);
      else if (nameElement) add(nameElement[1]);
      else add(match[2]);
    }

    const selfClosingRegex = new RegExp(
      `<${tag}\\b([^>]*)\\\\/>`,
      "gi"
    );
    for (const match of xml.matchAll(selfClosingRegex)) {
      const nameAttribute = (match[1] || "").match(/\\bNAME\\s*=\\s*["']([^"']+)["']/i);
      if (nameAttribute) add(nameAttribute[1]);
    }
  }
  return [...names];
}
async function fetchCatalog(type, company) {
  if (type === "companies") {
    const result = await requestTally("MIS Company Catalog", { requestType: "Collection", collectionType: "Company", fetchFields: ["Name"] });
    const names = extractNames(result.xml, ["COMPANY"]);
    return { items: names.map(name => ({ name })), endpoint: result.endpoint };
  }
  if (type === "ledgers") {
    const result = await requestTally("MIS Ledger Catalog", { company, requestType: "Collection", collectionType: "Ledger", fetchFields: ["Name"] });
    const names = extractNames(result.xml, ["LEDGER", "LEDGERNAME"]);
    return { items: names.map(name => ({ name })), endpoint: result.endpoint };
  }
  throw new Error("Unsupported Tally catalog type.");
}

async function postRawTally(xml) {
  const TallySettings = require("./models/TallySettings");
  const savedSettings = await TallySettings.findOne({ key: "default" }).select("tallyUrl companyName").lean().catch(() => null);
  const endpoint = savedSettings?.tallyUrl || process.env.TALLY_HTTP_URL || "http://127.0.0.1:9000";
  const company = savedSettings?.companyName;
  const safeXml = company && !/<SVCURRENTCOMPANY>/i.test(xml)
    ? xml.replace(/<REQUESTDESC>/i, `<REQUESTDESC><STATICVARIABLES><SVCURRENTCOMPANY>${escapeXml(company)}</SVCURRENTCOMPANY></STATICVARIABLES>`)
    : xml;
  const response = await fetch(endpoint, { method:"POST", headers:{"Content-Type":"text/xml; charset=utf-8",Accept:"text/xml"}, body:safeXml, signal:AbortSignal.timeout(Number(process.env.TALLY_HTTP_TIMEOUT_MS||20000)) });
  const body = await response.text();
  if (!response.ok) throw new Error(`TallyPrime returned HTTP ${response.status}`);
  const line = body.match(/<(?:LINEERROR|ERROR)>([\s\S]*?)<\/(?:LINEERROR|ERROR)>/i);
  if (line) throw new Error(line[1].replace(/<[^>]+>/g,"").trim());
  return body;
}

async function requestViaAgent(xml) {
  const TallyAgentJob = require("./models/TallyAgentJob");
  const waitMs = Number(process.env.TALLY_AGENT_JOB_TIMEOUT_MS || 90000);
  const job = await TallyAgentJob.create({
    xml,
    status: "QUEUED",
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
  });
  console.info(`[TALLY AGENT JOB ${job._id}] queued; waiting up to ${waitMs}ms`);
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    const current = await TallyAgentJob.findById(job._id).lean();
    if (!current) throw new Error("Tally connector job disappeared.");
    if (current.status === "SUCCEEDED") {
      console.info(`[TALLY AGENT JOB ${job._id}] completed successfully`);
      await TallyAgentJob.deleteOne({ _id: job._id });
      return current.responseXml;
    }
    if (current.status === "FAILED") {
      console.error(`[TALLY AGENT JOB ${job._id}] failed: ${current.error || "unknown error"}`);
      await TallyAgentJob.deleteOne({ _id: job._id });
      throw new Error(current.error || "Tally connector failed.");
    }
    await new Promise(resolve => setTimeout(resolve, 700));
  }
  console.error(`[TALLY AGENT JOB ${job._id}] timed out after ${waitMs}ms`);
  await TallyAgentJob.updateOne({ _id: job._id, status: { $in: ["QUEUED","CLAIMED"] } }, {
    $set: { status: "EXPIRED", error: "Connector response timed out." }
  });
  throw new Error(`Tally connector did not respond within ${waitMs}ms. Check that the Windows connector is running and online.`);
}

module.exports = { requestViaAgent, DEFAULT_REPORTS, buildExportRequest, requestTally, fetchCatalog, postRawTally };

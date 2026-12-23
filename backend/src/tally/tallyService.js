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

function buildExportRequest(reportName, { company, fromDate, toDate, format = "XML" } = {}) {
  const variables = [
    company ? `<SVCURRENTCOMPANY>${escapeXml(company)}</SVCURRENTCOMPANY>` : "",
    fromDate ? `<SVFROMDATE>${escapeXml(tallyDate(fromDate))}</SVFROMDATE>` : "",
    toDate ? `<SVTODATE>${escapeXml(tallyDate(toDate))}</SVTODATE>` : "",
    `<SVEXPORTFORMAT>$$SysName:${escapeXml(format)}</SVEXPORTFORMAT>`
  ].filter(Boolean).join("");
  return `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export Data</TALLYREQUEST><TYPE>Data</TYPE><ID>${escapeXml(reportName)}</ID></HEADER><BODY><DESC><STATICVARIABLES>${variables}</STATICVARIABLES></DESC></BODY></ENVELOPE>`;
}

function extractTagCount(xml) {
  const matches = xml.match(/<(VOUCHER|LEDGER|ALLLEDGERENTRIES\.LIST|ALLINVENTORYENTRIES\.LIST)(?:\s|>)/gi) || [];
  return matches.length;
}

async function requestTally(reportName, options = {}) {
  const endpoint = process.env.TALLY_HTTP_URL || "http://127.0.0.1:9000";
  const timeoutMs = Number(process.env.TALLY_HTTP_TIMEOUT_MS || 20000);
  const body = buildExportRequest(reportName, options);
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

module.exports = { DEFAULT_REPORTS, buildExportRequest, requestTally };

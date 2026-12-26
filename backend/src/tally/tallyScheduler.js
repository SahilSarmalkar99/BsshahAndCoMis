const crypto = require('crypto');
const TallySettings = require('./models/TallySettings');
const TallySyncRun = require('./models/TallySyncRun');
const TallyApproval = require('./models/TallyApproval');
const { requestTally } = require('./tallyService');

let timer = null;
let running = false;
const REPORTS = [
  { key: 'company-list', name: 'Company List' },
  { key: 'ledger-list', name: 'Ledger Vouchers' },
  { key: 'day-book', name: 'Day Book' },
  { key: 'balance-sheet', name: 'Balance Sheet' },
  { key: 'profit-loss', name: 'Profit & Loss' },
  { key: 'cash-flow', name: 'Cash Flow data (review required)' },
  { key: 'debtors-outstanding', name: 'Debtors Outstanding' },
  { key: 'creditors-outstanding', name: 'Creditors Outstanding' }
];

async function runScheduledSync() {
  if (running) return { skipped: true, reason: 'A scheduled sync is already running.' };
  running = true;
  const results = [];
  try {
    const settings = await TallySettings.findOne({ key: 'default' }).select('companyName tallyUrl').lean();
    if (!settings?.companyName) return { skipped: true, reason: 'No TallyPrime company is configured.' };
    for (const report of REPORTS) {
      try {
        let result;
        try { result = await requestTally(report.name, { company: settings.companyName }); }
        catch (firstError) { await new Promise(resolve => setTimeout(resolve, 1500)); result = await requestTally(report.name, { company: settings.companyName }); }
        const payload = { content: result.xml, endpoint: result.endpoint, scheduled: true };
        const hash = crypto.createHash('sha256').update(result.xml).digest('hex');
        const duplicate = await TallySyncRun.findOne({ companyName: settings.companyName, reportKey: report.key, payloadHash: hash, syncedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }).select('_id').lean();
        if (duplicate) { results.push({ reportKey: report.key, status: 'UNCHANGED' }); continue; }
        const run = await TallySyncRun.create({ companyName: settings.companyName, reportKey: report.key, status: 'SUCCESS', recordCount: result.recordCount, message: 'Scheduled read-only synchronization completed.', sourceMachine: 'MIS scheduled sync', payload, payloadHash: hash });
        await TallyApproval.create({ type: 'REPORT_REVIEW', title: `${report.key} report synchronized`, companyName: settings.companyName, summary: `A scheduled read-only ${report.key} export completed. Records detected: ${result.recordCount}. Review before relying on this data. No Tally entry or statutory return was posted.`, details: { syncRunId: run._id, reportKey: report.key, recordCount: result.recordCount, scheduled: true } });
        results.push({ reportKey: report.key, status: 'SUCCESS', recordCount: result.recordCount });
      } catch (error) {
        await TallySyncRun.create({ companyName: settings.companyName, reportKey: report.key, status: 'FAILED', message: String(error.message || error).slice(0, 1000), sourceMachine: 'MIS scheduled sync', recordCount: 0 });
        results.push({ reportKey: report.key, status: 'FAILED', message: error.message });
      }
    }
    return { results };
  } finally { running = false; }
}

function startTallyScheduler() {
  const minutes = Number(process.env.TALLY_AUTO_SYNC_INTERVAL_MINUTES || 0);
  if (!Number.isFinite(minutes) || minutes < 5) {
    console.log('Tally scheduled sync is disabled. Set TALLY_AUTO_SYNC_INTERVAL_MINUTES to 5 or more to enable it.');
    return;
  }
  if (timer) clearInterval(timer);
  const interval = minutes * 60 * 1000;
  console.log(`Tally scheduled sync enabled: every ${minutes} minutes.`);
  // First run is delayed to avoid competing with startup and database initialization.
  timer = setInterval(() => runScheduledSync().then(r => console.log('Tally scheduled sync:', JSON.stringify(r))).catch(e => console.error('Tally scheduled sync failed:', e.message)), interval);
  timer.unref?.();
}
module.exports = { startTallyScheduler, runScheduledSync };

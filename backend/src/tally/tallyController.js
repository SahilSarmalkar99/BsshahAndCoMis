const crypto = require('crypto');
const TallySyncRun = require('./models/TallySyncRun');
const TallyApproval = require('./models/TallyApproval');

const ALLOWED_REPORTS = new Set(['company-list','ledger-list','day-book','balance-sheet','profit-loss','cash-flow','debtors-outstanding','creditors-outstanding']);
const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;

function agentAuth(req, res, next) {
  const configured = process.env.TALLY_AGENT_TOKEN;
  const supplied = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!configured || configured.length < 32 || !supplied || supplied.length !== configured.length || !crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(configured))) {
    return res.status(401).json({ success: false, message: 'Invalid integration agent credentials' });
  }
  next();
}

async function status(req, res) {
  const latest = await TallySyncRun.findOne().sort({ syncedAt: -1 }).select('companyName reportKey status syncedAt sourceMachine').lean();
  const pendingApprovals = await TallyApproval.countDocuments({ status: 'PENDING' });
  res.json({ success: true, mode: 'READ_ONLY', writeToTallyEnabled: false, agentConfigured: Boolean(process.env.TALLY_AGENT_TOKEN), latestSync: latest, pendingApprovals });
}

async function listRuns(req, res) {
  const items = await TallySyncRun.find().sort({ syncedAt: -1 }).limit(100).select('-payload').lean();
  res.json({ success: true, items });
}

async function listApprovals(req, res) {
  const items = await TallyApproval.find().sort({ createdAt: -1 }).limit(100).populate('reviewedBy', 'name email').lean();
  res.json({ success: true, items });
}

async function reviewApproval(req, res) {
  const { decision, comment = '' } = req.body || {};
  if (!['APPROVED','REJECTED'].includes(decision)) return res.status(400).json({ success: false, message: 'Decision must be APPROVED or REJECTED' });
  if (typeof comment !== 'string' || comment.length > 1000) return res.status(400).json({ success: false, message: 'Invalid review comment' });
  const item = await TallyApproval.findOneAndUpdate(
    { _id: req.params.id, status: 'PENDING' },
    { $set: { status: decision, reviewedBy: req.user._id, reviewedAt: new Date(), reviewComment: comment.trim() } },
    { new: true, runValidators: true }
  );
  if (!item) return res.status(409).json({ success: false, message: 'Approval not found or already reviewed' });
  // Approval is an audit decision only. It never triggers a Tally write or statutory filing.
  res.json({ success: true, item, message: `Review ${decision.toLowerCase()} recorded. No accounting entry was posted to TallyPrime.` });
}

async function ingest(req, res) {
  const body = req.body || {};
  if (!ALLOWED_REPORTS.has(body.reportKey)) return res.status(400).json({ success: false, message: 'Report type is not permitted for read-only synchronization' });
  if (typeof body.companyName !== 'string' || !body.companyName.trim() || body.companyName.length > 160) return res.status(400).json({ success: false, message: 'Valid companyName is required' });
  const serialized = JSON.stringify(body.data ?? null);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PAYLOAD_BYTES) return res.status(413).json({ success: false, message: 'Payload exceeds 2 MB limit' });
  const payloadHash = crypto.createHash('sha256').update(serialized).digest('hex');
  const duplicate = await TallySyncRun.findOne({ companyName: body.companyName.trim(), reportKey: body.reportKey, payloadHash, syncedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }).select('_id').lean();
  if (duplicate) return res.status(200).json({ success: true, duplicate: true, message: 'Identical payload already synchronized; duplicate skipped', id: duplicate._id });
  const run = await TallySyncRun.create({
    companyName: body.companyName.trim(), reportKey: body.reportKey,
    status: body.status === 'FAILED' ? 'FAILED' : 'SUCCESS',
    recordCount: Number.isInteger(body.recordCount) && body.recordCount >= 0 ? body.recordCount : 0,
    message: typeof body.message === 'string' ? body.message.slice(0, 1000) : '',
    sourceMachine: typeof body.sourceMachine === 'string' ? body.sourceMachine.slice(0, 120) : '',
    payload: body.data ?? null, payloadHash
  });
  if (run.status === 'SUCCESS') {
    await TallyApproval.create({ type: 'REPORT_REVIEW', title: `${body.reportKey} report synchronized`, companyName: body.companyName.trim(), summary: `A read-only ${body.reportKey} report was synchronized from TallyPrime. Records: ${run.recordCount}. Review the report before relying on it for management or compliance decisions. This approval does not post anything back to TallyPrime.`, details: { syncRunId: run._id, reportKey: body.reportKey, recordCount: run.recordCount } });
  }
  res.status(201).json({ success: true, id: run._id, message: 'Read-only data synchronized' });
}

async function getRunPayload(req, res) {
  const item = await TallySyncRun.findById(req.params.id).select('+payload').lean();
  if (!item) return res.status(404).json({ success: false, message: 'Synchronization record not found' });
  res.json({ success: true, item });
}

module.exports = { agentAuth, status, listRuns, listApprovals, reviewApproval, ingest, getRunPayload };

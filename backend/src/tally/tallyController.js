const crypto = require('crypto');
const TallySyncRun = require('./models/TallySyncRun');
const TallyApproval = require('./models/TallyApproval');
const TallyLedgerMapping = require('./models/TallyLedgerMapping');
const TallySettings = require('./models/TallySettings');
const TallyAgentJob = require('./models/TallyAgentJob');
const User = require('../models/User');
const Client = require('../master/models/clientSchema');
const SubActivity = require('../master/models/subActivitySchema');
const ChargeType = require('../master/models/chargeTypeSchema');
const ExpenseAccountHead = require('../master/models/expenseAccountHeadSchema');
const { fetchCatalog } = require('./tallyService');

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


async function catalog(req, res) {
  const type = String(req.query.type || "");
  const company = typeof req.query.company === "string" ? req.query.company.trim().slice(0, 160) : "";
  const requestId = crypto.randomUUID();
  console.info(`[TALLY CATALOG ${requestId}] start type=${type || "missing"} company=${company || "default"}`);
  try {
    const result = await fetchCatalog(type, company);
    console.info(`[TALLY CATALOG ${requestId}] success type=${type} records=${result.items.length} source=${result.endpoint || "connector"}`);
    res.set("Cache-Control", "no-store");
    res.json({ success: true, type, count: result.items.length, items: result.items });
  } catch (error) {
    console.error(`[TALLY CATALOG ${requestId}] failed type=${type}: ${error.message}`);
    res.status(502).json({ success: false, message: error.message || "Could not read the TallyPrime catalog." });
  }
}

const MAPPING_MODULES = ['customer-ledger','activity-ledger','charge-ledger','expense-ledger'];
function requireMappingPermission(req, res, moduleKey, action = 'read') {
  if (req.user?.role === 'ADMIN') return true;
  const permission = req.user?.permissions?.find(item => item.module === moduleKey);
  if (permission?.actions?.includes(action)) return true;
  res.status(403).json({ success:false, message:`Your System Admin has not granted ${action} access to ${moduleKey}.` });
  return false;
}
async function getContext(req, res) {
  const settings = await TallySettings.findOne({ key:'default' }).select('companyName tallyUrl financialYear state').lean();
  res.set('Cache-Control', 'no-store');
  res.json({ success:true, item: settings || { companyName:'', financialYear:'', state:'' } });
}
async function listMisCatalog(req, res) {
  const moduleKey = String(req.query.moduleKey || '');
  const config = {
    'customer-ledger': { Model: Client, label: 'Client' },
    'activity-ledger': { Model: SubActivity, label: 'Sub-Activity' },
    'charge-ledger': { Model: ChargeType, label: 'Charge Type' },
    'expense-ledger': { Model: ExpenseAccountHead, label: 'Expense Account Head' }
  }[moduleKey];
  if (!config) return res.status(400).json({ success:false, message:'Invalid Tally mapping module.' });
  if (!requireMappingPermission(req,res,moduleKey,'read')) return;
  const items = await config.Model.find({ status:'ACTIVE' }).select('_id name code').sort({ name:1 }).limit(1000).lean();
  res.set('Cache-Control', 'no-store');
  res.json({ success:true, moduleKey, items: items.map(item => ({ id:String(item._id), name:item.name, code:item.code || '' })) });
}
async function getSettings(req, res) {
  const item = await TallySettings.findOne({ key:'default' }).lean();
  res.json({ success:true, item: item || { companyName:'', tallyUrl:'', financialYear:'', gstin:'', state:'' } });
}
async function saveSettings(req, res) {
  const body = req.body || {};
  const companyName = String(body.companyName || '').trim();
  if (!companyName || companyName.length > 160) return res.status(400).json({ success:false, message:'Select a valid TallyPrime company first.' });
  const tallyUrl = String(body.tallyUrl || '').trim();
  if (tallyUrl) { try { const parsed = new URL(tallyUrl); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(); } catch { return res.status(400).json({ success:false, message:'Enter a valid TallyPrime HTTP URL, e.g. http://127.0.0.1:9000.' }); } }
  const gstin = String(body.gstin || '').trim().toUpperCase();
  if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) return res.status(400).json({ success:false, message:'GSTIN must contain exactly 15 letters/numbers.' });
  const item = await TallySettings.findOneAndUpdate({ key:'default' }, { $set:{ companyName, tallyUrl, financialYear:String(body.financialYear || '').trim().slice(0,20), gstin, state:String(body.state || '').trim().slice(0,80), updatedBy:req.user._id } }, { upsert:true, new:true, runValidators:true });
  res.json({ success:true, item, message:'Shared Tally settings saved.' });
}
async function listMappings(req, res) {
  const moduleKey = String(req.query.moduleKey || '');
  if (!MAPPING_MODULES.includes(moduleKey)) return res.status(400).json({ success:false, message:'Invalid mapping section.' });
  if (!requireMappingPermission(req,res,moduleKey,'read')) return;
  const settings = await TallySettings.findOne({key:'default'}).lean();
  const items = await TallyLedgerMapping.find({ companyName:settings?.companyName || '', moduleKey }).sort({misName:1}).lean();
  res.json({success:true,items});
}
async function saveMapping(req,res) {
  const { moduleKey, misRecordId, misName, tallyLedgerName } = req.body || {};
  if (!MAPPING_MODULES.includes(moduleKey)) return res.status(400).json({success:false,message:'Invalid mapping section.'});
  if (req.user?.role !== 'ADMIN') { const granted = req.user?.permissions?.find(item => item.module === moduleKey)?.actions || []; if (!granted.includes('create') && !granted.includes('update')) return res.status(403).json({success:false,message:`Your System Admin has not granted add or update access to ${moduleKey}.`}); }
  if (!/^[a-f\d]{24}$/i.test(String(misRecordId || '')) || !String(misName || '').trim() || !String(tallyLedgerName || '').trim()) return res.status(400).json({success:false,message:'Select an MIS master and a Tally ledger.'});
  const settings = await TallySettings.findOne({key:'default'}).lean();
  if (!settings?.companyName) return res.status(409).json({success:false,message:'System Admin must save the Tally company in Tally Setting first.'});
  const item = await TallyLedgerMapping.findOneAndUpdate({companyName:settings.companyName,moduleKey,misRecordId},{$set:{misName:String(misName).trim(),tallyLedgerName:String(tallyLedgerName).trim(),updatedBy:req.user._id},$setOnInsert:{createdBy:req.user._id}},{upsert:true,new:true,runValidators:true});
  res.json({success:true,item,message:'Mapping saved.'});
}
async function deleteMapping(req,res) {
  const item = await TallyLedgerMapping.findById(req.params.id);
  if (!item) return res.status(404).json({success:false,message:'Mapping not found.'});
  if (!requireMappingPermission(req,res,item.moduleKey,'delete')) return;
  await item.deleteOne();
  res.json({success:true,message:'Mapping deleted.'});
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

async function agentNextJob(req, res) {
  const job = await TallyAgentJob.findOneAndUpdate(
    { status: 'QUEUED', expiresAt: { $gt: new Date() } },
    { $set: { status: 'CLAIMED', claimedAt: new Date(), connectorId: String(req.headers['x-connector-id'] || 'office-pc').slice(0,120) } },
    { sort: { createdAt: 1 }, new: true }
  ).select('_id xml').lean();
  if (!job) return res.json({ success: true, job: null });
  return res.json({ success: true, job: { id: String(job._id), tallyXml: job.xml } });
}

async function agentJobResult(req, res) {
  const body = req.body || {};
  const id = req.params.id;
  const job = await TallyAgentJob.findById(id);
  if (!job) return res.status(404).json({ success:false, message:'Connector job not found or expired.' });
  if (job.status !== 'CLAIMED') return res.status(409).json({ success:false, message:'Job is not awaiting a connector result.' });
  if (body.status === 'succeeded') {
    if (typeof body.tallyResponse !== 'string' || !body.tallyResponse.trim()) return res.status(400).json({ success:false, message:'Tally XML response is required.' });
    if (Buffer.byteLength(body.tallyResponse, 'utf8') > 8 * 1024 * 1024) return res.status(413).json({ success:false, message:'Tally response exceeds 8 MB.' });
    job.status = 'SUCCEEDED';
    job.responseXml = body.tallyResponse;
  } else {
    job.status = 'FAILED';
    job.error = String(body.error || 'Connector reported a failed Tally request.').slice(0,1000);
  }
  job.completedAt = new Date();
  await job.save();
  return res.json({ success:true, message:'Connector result received.' });
}

async function agentHeartbeat(req, res) {
  res.set('Cache-Control','no-store');
  return res.json({ success:true, connectorId:String(req.headers['x-connector-id'] || 'office-pc').slice(0,120), receivedAt:new Date().toISOString() });
}

async function getRunPayload(req, res) {
  const item = await TallySyncRun.findById(req.params.id).select('+payload').lean();
  if (!item) return res.status(404).json({ success: false, message: 'Synchronization record not found' });
  res.json({ success: true, item });
}


module.exports = { agentNextJob, agentJobResult, agentHeartbeat, agentAuth, catalog, getContext, listMisCatalog, getSettings, saveSettings, listMappings, saveMapping, deleteMapping, status, listRuns, listApprovals, reviewApproval, ingest, getRunPayload };

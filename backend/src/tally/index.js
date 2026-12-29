const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth');
const controller = require('./tallyController');
const tallyApi = require('./tallyApiController');
const scheduler = require('./tallyScheduler');
const compliance = require('./complianceController');
const multer = require('multer');
const complianceUpload = multer({storage:multer.memoryStorage(),limits:{fileSize:15*1024*1024}});
const router = express.Router();

// Local agent has a separate token and can only submit allowlisted read-only exports.
const agentRouter = express.Router();
agentRouter.use(controller.agentAuth);
agentRouter.post('/sync', express.json({ limit: '2mb' }), controller.ingest);
agentRouter.post('/heartbeat', controller.agentHeartbeat);
agentRouter.post('/jobs/next', controller.agentNextJob);
agentRouter.post('/jobs/:id/result', express.json({ limit: '9mb' }), controller.agentJobResult);
router.use('/agent', agentRouter);

// Existing Employee Access permissions are the single source of truth.
router.use(authenticate);
const requireTallyRead = (moduleKey) => (req, res, next) => {
  if (req.user?.role === 'ADMIN') return next();
  const granted = req.user?.permissions?.some(p => p.module === moduleKey && p.actions?.includes('read'));
  if (!granted) return res.status(403).json({ success:false, message:'Your System Admin has not granted access to this Tally section.' });
  next();
};
router.get('/context', controller.getContext);
router.get('/mis-catalog', controller.listMisCatalog);
router.get('/settings', requireAdmin, controller.getSettings);
router.put('/settings', requireAdmin, controller.saveSettings);
router.get('/mappings', controller.listMappings);
router.post('/mappings', controller.saveMapping);
router.delete('/mappings/:id', controller.deleteMapping);
router.get('/catalog', (req, res, next) => {
  if (req.user?.role === 'ADMIN') return controller.catalog(req, res, next);
  const moduleKey = String(req.query.moduleKey || '');
  if (!['customer-ledger','activity-ledger','charge-ledger','expense-ledger'].includes(moduleKey)) return res.status(400).json({success:false,message:'A valid Tally mapping moduleKey is required.'});
  const granted = req.user?.permissions?.some(p => p.module === moduleKey && p.actions?.includes('read'));
  if (!granted) return res.status(403).json({ success:false, message:`Your System Admin has not granted access to ${moduleKey}.` });
  return controller.catalog(req, res, next);
});
router.get('/status', requireTallyRead('sync-history'), controller.status);
router.post('/sync-now', requireAdmin, async (req,res) => { try { const result = await scheduler.runScheduledSync(); res.json({ success:true, ...result }); } catch (error) { res.status(502).json({ success:false, message:error.message || 'Scheduled sync failed.' }); } });
// Compliance automation endpoints: all email dispatch actions are administrator-only.
router.get('/compliance/config', requireAdmin, compliance.getConfig);
router.put('/compliance/config', requireAdmin, compliance.saveConfig);
router.get('/compliance/cash-flow', requireAdmin, compliance.cashFlow);
router.get('/compliance/gst-validation', requireAdmin, compliance.gstValidation);
router.get('/compliance/gstr1', requireAdmin, compliance.gstr1);
router.post('/compliance/gstr2b/reconcile', requireAdmin, complianceUpload.single('file'), compliance.gstr2bReconcile);
router.post('/compliance/bank-reconcile', requireAdmin, complianceUpload.single('file'), compliance.bankReconcile);
router.post('/compliance/gstr1/resolve', requireAdmin, (req,res,next)=>{ req.query.resolve='true'; return compliance.gstr1(req,res,next); });
router.post('/compliance/tds-reconciliation', requireAdmin, compliance.tdsReconciliation);
router.post('/compliance/monthly-mis/send', requireAdmin, compliance.monthlyMisSend);
router.get('/compliance/debtor-reminders/preview', requireAdmin, compliance.debtorReminderPreview);
router.post('/compliance/debtor-reminders/send', requireAdmin, compliance.debtorReminderSend);
router.get('/sync-runs', requireTallyRead('sync-history'), controller.listRuns);
router.get('/approvals', requireTallyRead('sync-history'), controller.listApprovals);
router.get('/sync-runs/:id/payload', requireTallyRead('sync-history'), controller.getRunPayload);
router.post('/approvals/:id/review', requireAdmin, controller.reviewApproval);

const apiRead = (moduleKey) => (req,res,next) => {
  if (req.user?.role === 'ADMIN' || req.user?.permissions?.some(p=>(p.module===moduleKey || (moduleKey==='tally-data' && ['customer-ledger','activity-ledger','charge-ledger','expense-ledger','invoice-posting','expense-posting','sync-history'].includes(p.module))) && p.actions?.includes('read'))) return next();
  return res.status(403).json({success:false,message:`Your System Admin has not granted read access to ${moduleKey}.`});
};
const apiWrite = (moduleKey) => (req,res,next) => {
  if (req.user?.role === 'ADMIN' || req.user?.permissions?.some(p=>p.module===moduleKey && (p.actions?.includes('create') || p.actions?.includes('update')))) return next();
  return res.status(403).json({success:false,message:`Your System Admin has not granted write access to ${moduleKey}.`});
};
router.get('/api/openapi.json', requireTallyRead('tally-data'), (req,res)=>res.sendFile(require('path').join(__dirname,'docs','openapi.json')));
router.get('/api/health', apiRead('tally-data'), tallyApi.health);
// Backward-compatible aliases for the progressive-data URL scheme used by
// newer frontend builds. Keep these before the generic /api/:resource route.
// The controller currently returns the same validated JSON payload; this
// prevents nested stream URLs from falling through as an unknown resource.
const streamResource = (req, res, next) => {
  const suffix = String(req.path || '').replace(/^\/api\/stream\/?/, '').replace(/^reports\//, 'reports/');
  const parts = suffix.split('/').filter(Boolean);
  if (parts[0] === 'reports' && parts[1]) req.params.resource = parts[1];
  else if (parts.length === 1) req.params.resource = parts[0];
  else if (parts.join('/') === 'groups/ledgers') req.params.resource = 'groups-ledgers';
  else return res.status(404).json({ message: `Unsupported Tally stream resource: ${suffix}` });
  return tallyApi.get(req, res, next);
};
router.get('/api/stream/reports/:resource', apiRead('tally-data'), (req, res, next) => {
  req.params.resource = req.params.resource;
  return tallyApi.get(req, res, next);
});
router.get('/api/stream/groups/ledgers', apiRead('tally-data'), (req, res, next) => {
  req.params.resource = 'groups-ledgers';
  return tallyApi.get(req, res, next);
});
router.get('/api/stream/:resource', apiRead('tally-data'), (req, res, next) => tallyApi.get(req, res, next));
router.post('/api/raw', requireAdmin, express.text({type:['text/xml','application/xml'],limit:'2mb'}), tallyApi.raw);
router.get('/api/groups/ledgers', apiRead('tally-data'), (req,res,next)=>{req.params.resource='groups-ledgers';tallyApi.get(req,res,next);});
router.get('/api/:resource', apiRead('tally-data'), tallyApi.get);
router.get('/api/ledger/:name', apiRead('tally-data'), tallyApi.get);
router.get('/api/ledgers/:name', apiRead('tally-data'), (req,res,next)=>{req.params.resource='ledger';tallyApi.get(req,res,next);});
router.get('/api/reports/:resource', apiRead('tally-data'), tallyApi.get);
router.get('/api/groups/:name/ledgers', apiRead('tally-data'), (req,res,next)=>{req.params.resource='group-ledgers';tallyApi.get(req,res,next);});
router.post('/api/:resource', apiWrite('tally-write'), tallyApi.create);

module.exports = router;

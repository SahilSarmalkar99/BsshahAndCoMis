const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth');
const controller = require('./tallyController');
const router = express.Router();

// Local agent has a separate token and can only submit allowlisted read-only exports.
const agentRouter = express.Router();
agentRouter.use(controller.agentAuth);
agentRouter.post('/sync', express.json({ limit: '2mb' }), controller.ingest);
router.use('/agent', agentRouter);

// Browser-facing controls are administrator-only.
router.use(authenticate, requireAdmin);
router.get('/status', controller.status);
router.get('/sync-runs', controller.listRuns);
router.get('/approvals', controller.listApprovals);
router.get('/sync-runs/:id/payload', controller.getRunPayload);
router.post('/approvals/:id/review', controller.reviewApproval);
module.exports = router;

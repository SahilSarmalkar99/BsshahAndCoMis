const mongoose = require('mongoose');

const TallyAgentJobSchema = new mongoose.Schema({
  status: { type: String, enum: ['QUEUED','CLAIMED','SUCCEEDED','FAILED','EXPIRED'], default: 'QUEUED', index: true },
  xml: { type: String, required: true, maxlength: 2 * 1024 * 1024 },
  responseXml: { type: String, default: '' },
  error: { type: String, default: '' },
  connectorId: { type: String, default: '', maxlength: 120 },
  claimedAt: Date,
  completedAt: Date,
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 86400 } }
}, { timestamps: true, versionKey: false });

TallyAgentJobSchema.index({ status: 1, createdAt: 1 });
module.exports = mongoose.models.TallyAgentJob || mongoose.model('TallyAgentJob', TallyAgentJobSchema);

const mongoose = require('mongoose');

const TallyApprovalSchema = new mongoose.Schema({
  type: { type: String, enum: ['REPORT_REVIEW','RECONCILIATION_REVIEW','IMPORT_REQUEST','COMMUNICATION_REQUEST'], required: true },
  title: { type: String, required: true, maxlength: 180 },
  companyName: { type: String, required: true, maxlength: 160 },
  summary: { type: String, required: true, maxlength: 5000 },
  details: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ['PENDING','APPROVED','REJECTED'], default: 'PENDING', index: true },
  requestedBy: { type: String, default: 'Tally Integration Agent' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewComment: { type: String, default: '', maxlength: 1000 }
}, { timestamps: true, versionKey: false });
module.exports = mongoose.models.TallyApproval || mongoose.model('TallyApproval', TallyApprovalSchema);

const mongoose = require('mongoose');

const TallySyncRunSchema = new mongoose.Schema({
  companyName: { type: String, required: true, trim: true, maxlength: 160 },
  reportKey: { type: String, required: true, enum: ['company-list','ledger-list','day-book','balance-sheet','profit-loss','cash-flow','debtors-outstanding','creditors-outstanding','mis-summary','gst-preparation','tds-preparation'] },
  status: { type: String, enum: ['SUCCESS','FAILED'], required: true },
  recordCount: { type: Number, default: 0, min: 0 },
  message: { type: String, default: '', maxlength: 1000 },
  sourceMachine: { type: String, default: '', maxlength: 120 },
  payload: { type: mongoose.Schema.Types.Mixed, select: false },
  payloadHash: { type: String, default: '', index: true },
  syncedAt: { type: Date, default: Date.now, index: true }
}, { timestamps: true, versionKey: false });
TallySyncRunSchema.index({ companyName: 1, reportKey: 1, syncedAt: -1 });
module.exports = mongoose.models.TallySyncRun || mongoose.model('TallySyncRun', TallySyncRunSchema);

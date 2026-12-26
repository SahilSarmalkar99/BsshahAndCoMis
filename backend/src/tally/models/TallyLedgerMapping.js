const mongoose = require('mongoose');
const TallyLedgerMappingSchema = new mongoose.Schema({
  companyName: { type: String, required: true, trim: true, maxlength: 160, index: true },
  moduleKey: { type: String, required: true, enum: ['customer-ledger','activity-ledger','charge-ledger','expense-ledger'], index: true },
  misRecordId: { type: mongoose.Schema.Types.ObjectId, required: true },
  misName: { type: String, required: true, trim: true, maxlength: 200 },
  tallyLedgerName: { type: String, required: true, trim: true, maxlength: 200 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, versionKey: false });
TallyLedgerMappingSchema.index({ companyName: 1, moduleKey: 1, misRecordId: 1 }, { unique: true });
module.exports = mongoose.models.TallyLedgerMapping || mongoose.model('TallyLedgerMapping', TallyLedgerMappingSchema);

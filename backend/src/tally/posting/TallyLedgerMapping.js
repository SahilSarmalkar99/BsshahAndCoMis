const mongoose = require('mongoose');
const TallyLedgerMappingSchema = new mongoose.Schema({
  mappingType: { type: String, enum: ['CLIENT','ACTIVITY','CHARGE','EXPENSE','GST'], required: true },
  misId: { type: String, required: true, trim: true },
  misName: { type: String, required: true, trim: true },
  tallyLedger: { type: String, required: true, trim: true },
  companyName: { type: String, required: true, trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true, versionKey: false });
TallyLedgerMappingSchema.index({ companyName: 1, mappingType: 1, misId: 1 }, { unique: true });
module.exports = mongoose.models.TallyLedgerMapping || mongoose.model('TallyLedgerMapping', TallyLedgerMappingSchema);

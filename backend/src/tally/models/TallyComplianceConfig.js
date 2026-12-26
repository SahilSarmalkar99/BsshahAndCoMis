const mongoose = require('mongoose');
const TallyComplianceConfigSchema = new mongoose.Schema({
  key: { type: String, default: 'default', unique: true },
  cashFlowClassifications: { type: Map, of: String, default: {} },
  monthlyRecipients: { type: [String], default: [] },
  reminderCc: { type: [String], default: [] },
  reminderMinimumDaysOverdue: { type: Number, default: 1, min: 1, max: 365 },
  reminderMinimumAmount: { type: Number, default: 0, min: 0 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, versionKey: false });
module.exports = mongoose.models.TallyComplianceConfig || mongoose.model('TallyComplianceConfig', TallyComplianceConfigSchema);

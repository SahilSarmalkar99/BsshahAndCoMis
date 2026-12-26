const mongoose = require('mongoose');
const TallySettingsSchema = new mongoose.Schema({
  key: { type: String, default: 'default', unique: true },
  companyName: { type: String, default: '', trim: true, maxlength: 160 },
  tallyUrl: { type: String, default: '', trim: true, maxlength: 500 },
  financialYear: { type: String, default: '', trim: true, maxlength: 20 },
  gstin: { type: String, default: '', trim: true, uppercase: true, maxlength: 15 },
  state: { type: String, default: '', trim: true, maxlength: 80 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, versionKey: false });
module.exports = mongoose.models.TallySettings || mongoose.model('TallySettings', TallySettingsSchema);

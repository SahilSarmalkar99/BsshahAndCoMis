const mongoose = require('mongoose');
const tallyEmployeeAccessSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  modules: [{ type: String, enum: ['customer-ledger','activity-ledger','charge-ledger','expense-ledger','invoice-posting','expense-posting','sync-history'] }]
}, { timestamps: true });
module.exports = mongoose.models.TallyEmployeeAccess || mongoose.model('TallyEmployeeAccess', tallyEmployeeAccessSchema);

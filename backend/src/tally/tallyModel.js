const mongoose = require("mongoose");
const syncRunSchema = new mongoose.Schema({
  company: { type: String, required: true, trim: true }, dataset: { type: String, required: true },
  status: { type: String, enum: ["SUCCESS", "FAILED"], required: true }, requestedAt: { type: Date, default: Date.now },
  completedAt: Date, recordCount: { type: Number, default: 0 }, message: String, reportName: String
}, { timestamps: true });
const approvalSchema = new mongoose.Schema({
  company: { type: String, required: true, trim: true },
  actionType: { type: String, enum: ["REPORT_REVIEW", "PAYMENT_REMINDER", "PAYMENT_ACKNOWLEDGEMENT", "GST_RETURN", "TDS_RETURN", "BANK_ADJUSTMENT"], required: true },
  title: { type: String, required: true }, summary: { type: String, required: true },
  details: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reviewedAt: Date, reviewNote: String
}, { timestamps: true });
module.exports = {
  SyncRun: mongoose.models.TallySyncRun || mongoose.model("TallySyncRun", syncRunSchema),
  Approval: mongoose.models.TallyApproval || mongoose.model("TallyApproval", approvalSchema)
};

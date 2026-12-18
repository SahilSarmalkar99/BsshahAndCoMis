const mongoose = require("mongoose");
const { Schema } = mongoose;
const EntrySchema = new Schema({
  fromTime: { type: String, required: true, trim: true },
  toTime: { type: String, required: true, trim: true },
  workDetails: { type: String, required: true, trim: true },
  assignment: { type: Schema.Types.ObjectId, ref: "TransactionRecord", default: null },
  assignmentTitle: { type: String, trim: true, default: "" },
  client: { type: Schema.Types.ObjectId, ref: "Client", default: null },
  clientName: { type: String, trim: true, default: "" },
  billingType: { type: String, enum: ["BILLABLE", "NON_BILLABLE"], required: true, default: "BILLABLE" },
  hours: { type: Number, min: 0, default: 0 }
}, { _id: true });
const DailyTimeSheetSchema = new Schema({
  employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
  workDate: { type: Date, required: true, index: true },
  entries: { type: [EntrySchema], validate: v => v.length > 0 },
  totalHours: { type: Number, min: 0, default: 0 },
  billableHours: { type: Number, min: 0, default: 0 },
  nonBillableHours: { type: Number, min: 0, default: 0 },
  lateComingHours: { type: Number, min: 0, default: 0 },
  earlyComingHours: { type: Number, min: 0, default: 0 },
  extraWorkingHours: { type: Number, min: 0, default: 0 },
  approvedEarlyWorkHours: { type: Number, min: 0, default: 0 },
  approvedExtraHours: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "APPROVED", index: true },
  approvalRemarks: { type: String, trim: true, default: "" },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });
DailyTimeSheetSchema.index({ employee:  1, workDate: 1 }, { unique: true });
module.exports = mongoose.models.DailyTimeSheet || mongoose.model("DailyTimeSheet", DailyTimeSheetSchema);

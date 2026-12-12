const mongoose = require("mongoose");
const { Schema, model } = mongoose;

const TransactionRecordSchema = new Schema({
  transactionType: { type: String, required: true, index: true },
  referenceNo: { type: String, trim: true, default: "", index: true },
  assignmentSeries: { type: String, trim: true, default: "ASSIGNMENT REGISTRATION" },
  assignmentNumber: { type: Number, default: null },
  assignmentYear: { type: Number, default: null, index: true },
  personName: { type: String, trim: true, default: "" },
  assignmentType: { type: String, trim: true, default: "" },
  subAssignment: { type: String, trim: true, default: "" },
  assignmentClass: { type: Schema.Types.ObjectId, ref: "AssignmentClass", default: null },
  financialYear: { type: String, trim: true, default: "" },
  assessmentYear: { type: String, trim: true, default: "" },
  responsiblePartner: { type: Schema.Types.ObjectId, ref: "User", default: null },
  responsibleManager: { type: Schema.Types.ObjectId, ref: "User", default: null },
  chargeable: { type: Boolean, default: true },
  chargeMode: { type: String, enum: ["FIXED", "HOURLY"], default: "FIXED" },
  scheduledDate: { type: Date, default: null },
  estimatedHours: { type: Number, min: 0, default: 0 },
  resourceEstimates: { type: [{ designation: String, resource: { type: Number, min: 0, default: 0 }, hours: { type: Number, min: 0, default: 0 } }], default: [] },
  dateOfSign: { type: Date, default: null },
  dateOfUpload: { type: Date, default: null },
  udinAckNo: { type: String, trim: true, default: "" },
  completionEntries: { type: [{ name: String, hourlyCharge: { type: Number, min: 0, default: 0 }, grade: String, hours: { type: Number, min: 0, default: 0 } }], default: [] },
  completed: { type: Boolean, default: false },
  completionDate: { type: Date, default: null },
  completionTime: { type: String, trim: true, default: "" },
  closingRemarks: { type: String, trim: true, default: "" },
  title: { type: String, trim: true, required: true },
  transactionDate: { type: Date, default: Date.now, index: true },
  client: { type: Schema.Types.ObjectId, ref: "Client", default: null, index: true },
  employee: { type: Schema.Types.ObjectId, ref: "Employee", default: null, index: true },
  assignedPartner: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
  approvalStatus: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING", index: true },
  approvalRemarks: { type: String, trim: true, default: "" },
  approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  approvedAt: { type: Date, default: null },
  allotmentStatus: { type: String, enum: ["UNASSIGNED", "ASSIGNED"], default: "UNASSIGNED", index: true },
  fromDate: { type: Date, default: null },
  toDate: { type: Date, default: null },
  amount: { type: Number, min: 0, default: 0 },
  description: { type: String, trim: true, default: "" },
  remarks: { type: String, trim: true, default: "" },
  status: {
    type: String,
    enum: ["DRAFT", "PENDING", "APPROVED", "REJECTED", "COMPLETED", "CANCELLED", "OPEN", "CLOSED"],
    default: "DRAFT",
    index: true
  },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null }
}, { timestamps: true, versionKey: false });

TransactionRecordSchema.index({ transactionType: 1, createdAt: -1 });
TransactionRecordSchema.index({ transactionType: 1, referenceNo: 1 });

module.exports = mongoose.models.TransactionRecord || model("TransactionRecord", TransactionRecordSchema);

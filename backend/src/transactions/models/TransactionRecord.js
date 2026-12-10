const mongoose = require("mongoose");
const { Schema, model } = mongoose;

const TransactionRecordSchema = new Schema({
  transactionType: { type: String, required: true, index: true },
  referenceNo: { type: String, trim: true, default: "", index: true },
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

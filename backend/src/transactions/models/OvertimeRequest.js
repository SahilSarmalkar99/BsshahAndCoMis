const mongoose = require("mongoose");
const { Schema } = mongoose;
const OvertimeRequestSchema = new Schema({
  employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
  workDate: { type: Date, required: true, index: true },
  fromTime: { type: String, required: true },
  toTime: { type: String, required: true },
  reason: { type: String, required: true, trim: true },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING", index: true },
  remarks: { type: String, trim: true, default: "" },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });
module.exports = mongoose.models.OvertimeRequest || mongoose.model("OvertimeRequest", OvertimeRequestSchema);

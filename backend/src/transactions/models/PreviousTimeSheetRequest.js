const mongoose = require("mongoose");
const { Schema } = mongoose;
const PreviousTimeSheetRequestSchema = new Schema({
  employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
  requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  workDate: { type: Date, required: true, index: true },
  reason: { type: String, required: true, trim: true },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED", "USED"], default: "PENDING", index: true },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  reviewRemarks: { type: String, trim: true, default: "" },
  usedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });
PreviousTimeSheetRequestSchema.index({ employee: 1, workDate: 1, status: 1 });
module.exports = mongoose.models.PreviousTimeSheetRequest || mongoose.model("PreviousTimeSheetRequest", PreviousTimeSheetRequestSchema);

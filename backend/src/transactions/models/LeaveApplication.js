const mongoose = require("mongoose");
const { Schema } = mongoose;

const ReviewerApprovalSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true, trim: true },
  role: { type: String, enum: ["ADMIN", "PARTNER", "EMPLOYEE"], required: true },
  designation: { type: String, default: "—", trim: true },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },
  remarks: { type: String, default: "" },
  reviewedAt: { type: Date, default: null }
}, { _id: false });

const LeaveApplicationSchema = new Schema({
  applicationNo: { type: Number, required: true, unique: true, index: true },
  applicationDate: { type: Date, required: true, immutable: true, default: Date.now },
  employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
  designation: { type: Schema.Types.ObjectId, ref: "Designation", default: null },
  submittedBy: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
  leaveType: { type: String, enum: ["FULL_DAY", "HALF_DAY", "EARLY_GOING"], required: true },
  earlyGoingTime: { type: String, default: "" },
  leaveFrom: { type: Date, required: true },
  leaveTo: { type: Date, required: true },
  contactNo: { type: String, required: true, trim: true },
  reason: { type: String, required: true, trim: true },
  reviewerApprovals: { type: [ReviewerApprovalSchema], default: [] },

  // Legacy fields retained so previously submitted leave records remain readable.
  partnerStatus: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },
  partnerRemarks: { type: String, default: "" },
  partnerReviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  partnerReviewedAt: { type: Date, default: null },
  adminStatus: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },
  adminRemarks: { type: String, default: "" },
  adminReviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  adminReviewedAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.models.LeaveApplication ||
  mongoose.model("LeaveApplication", LeaveApplicationSchema);

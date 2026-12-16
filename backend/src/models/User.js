const mongoose = require("mongoose");

const PermissionSchema = new mongoose.Schema({
  module: { type: String, required: true, trim: true },
  actions: {
    type: [String],
    enum: ["read", "create", "update", "delete"],
    default: ["read"]
  }
}, { _id: false });

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ["ADMIN", "PARTNER", "EMPLOYEE"], default: "EMPLOYEE", index: true },
  userCategory: { type: String, enum: ["HR_ADMIN", "PROFESSIONAL_TEAM", "DEPARTMENT"], default: "DEPARTMENT", index: true },
  roles: { type: [String], default: [] },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", default: null, index: true },
  permissions: { type: [PermissionSchema], default: [] },
  isActive: { type: Boolean, default: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.models.User || mongoose.model("User", UserSchema);

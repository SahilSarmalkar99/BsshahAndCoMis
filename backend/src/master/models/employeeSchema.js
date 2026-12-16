const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const EmployeeSchema = new Schema({
  name: { type: String, required: true, trim: true, index: true },
  email: { type: String, lowercase: true, trim: true, default: "", index: true },
  employeeCode: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
  employeeClass: { type: String, trim: true, default: "" },
  responsibleRoles: { type: [String], enum: ["PARTNER", "MANAGER"], default: [] },
  designation: { type: Schema.Types.ObjectId, ref: "Designation", default: null, index: true },
  department: { type: Schema.Types.ObjectId, ref: "Department", default: null, index: true },
  qualification: { type: String, trim: true, default: "" },
  dateOfBirth: { type: Date, default: null },
  dateOfJoining: { type: Date, default: null },
  articleStartDate: { type: Date, default: null },
  aadhaarNo: { type: String, trim: true, default: "", select: false },
  bankAccountNo: { type: String, trim: true, default: "", select: false },
  bankName: { type: String, trim: true, default: "" },
  workStartTime: { type: String, trim: true, default: "" },
  workEndTime: { type: String, trim: true, default: "" },
  workTime: { type: String, trim: true, default: "" },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.Employee || model("Employee", EmployeeSchema);

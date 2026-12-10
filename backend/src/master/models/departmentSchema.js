const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const DepartmentSchema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  code: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.Department || model("Department", DepartmentSchema);

const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const DesignationSchema = new Schema({
  name: { type: String, required: true, trim: true },
  department: { type: Schema.Types.ObjectId, ref: "Department", default: null, index: true },
  code: { type: String, trim: true, uppercase: true, default: "" },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.Designation || model("Designation", DesignationSchema);

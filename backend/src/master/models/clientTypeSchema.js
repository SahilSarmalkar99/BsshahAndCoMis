const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const ClientTypeSchema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  code: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
  description: { type: String, trim: true, default: "" },
  isSmeGroup: { type: Boolean, default: true },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.ClientType || model("ClientType", ClientTypeSchema);

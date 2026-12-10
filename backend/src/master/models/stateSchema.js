const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const StateSchema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  code: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
  gstStateCode: { type: String, trim: true, default: "" },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.State || model("State", StateSchema);

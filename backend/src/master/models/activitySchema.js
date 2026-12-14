const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const ActivitySchema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  category: { type: String, trim: true, default: "", index: true },
  description: { type: String, trim: true, default: "" },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.Activity || model("Activity", ActivitySchema);

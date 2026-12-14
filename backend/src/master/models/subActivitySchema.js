const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const SubActivitySchema = new Schema({
  name: { type: String, required: true, trim: true },
  activity: { type: Schema.Types.ObjectId, ref: "Activity", required: true, index: true },
  sacCode: { type: Schema.Types.ObjectId, ref: "HsnSac", default: null, index: true },
  category: { type: String, trim: true, default: "", index: true },
  description: { type: String, trim: true, default: "" },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.SubActivity || model("SubActivity", SubActivitySchema);

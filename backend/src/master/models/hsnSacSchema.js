const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const HsnSacSchema = new Schema({
  code: { type: String, required: true, trim: true, uppercase: true, unique: true, index: true },
  description: { type: String, trim: true, default: "" },
  codeType: { type: String, enum: ["HSN", "SAC"], required: true, index: true },
  gstRate: { type: Number, required: true, min: 0, max: 100 },
  withinStateRate: { type: Number, default: 0, min: 0, max: 100 },
  outsideStateRate: { type: Number, default: 0, min: 0, max: 100 },
  taxComponents: {
    cgst: { type: Number, default: 0, min: 0, max: 100 },
    sgst: { type: Number, default: 0, min: 0, max: 100 },
    igst: { type: Number, default: 0, min: 0, max: 100 },
    utgst: { type: Number, default: 0, min: 0, max: 100 }
  },
  applicability: {
    type: String,
    enum: ["WITHIN_STATE", "OUTSIDE_STATE", "BOTH"],
    default: "BOTH"
  },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.HsnSac || model("HsnSac", HsnSacSchema);

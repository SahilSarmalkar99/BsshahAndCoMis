const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const ChargeTypeSchema = new Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  calculationType: { type: String, enum: ["VALUE", "PERCENTAGE"], required: true },
  value: { type: Number, min: 0, default: 0 },
  percentage: { type: Number, min: 0, max: 100, default: 0 },
  percentageComponent: { type: String, enum: ["SGST", "CGST", "IGST", null], default: null },
  // Interpreted from the note as a charge applied to out-of-pocket expenses.
  appliesToOutOfPocket: { type: Boolean, default: false },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.ChargeType || model("ChargeType", ChargeTypeSchema);

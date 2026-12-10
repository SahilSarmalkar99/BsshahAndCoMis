const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const CurrencySchema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  code: { type: String, required: true, trim: true, uppercase: true, unique: true },
  symbol: { type: String, trim: true, default: "" },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.Currency || model("Currency", CurrencySchema);

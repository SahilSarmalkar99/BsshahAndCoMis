const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const SupplierSchema = new Schema({
  name: { type: String, required: true, trim: true, index: true },
  supplierCode: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
  partyType: { type: String, enum: ["SUPPLIER", "PETTY_CASH", "THIRD_PARTY", "OTHER"], default: "SUPPLIER" },
  gstNo: { type: String, trim: true, uppercase: true, default: "", maxlength: 15, index: true },
  contactNo: { type: String, trim: true, default: "" },
  email: { type: String, trim: true, lowercase: true, default: "" },
  address: { type: String, trim: true, default: "" },
  state: { type: Schema.Types.ObjectId, ref: "State", default: null },
  expenseAccountHead: { type: Schema.Types.ObjectId, ref: "ExpenseAccountHead", default: null },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.Supplier || model("Supplier", SupplierSchema);

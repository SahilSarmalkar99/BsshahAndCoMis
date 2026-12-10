const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

const AssignmentClassSchema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  code: { type: String, required: true, trim: true, uppercase: true, unique: true },
  // Seed the four labels from the business owner; names below are provisional.
  category: {
    type: String,
    enum: [
      "CLIENT_CHARGEABLE_ASSESSMENT",
      "FOC",
      "NON_CHARGEABLE_CREATION_ASSESSMENT",
      "NON_CHARGEABLE_MAINTENANCE_ASSESSMENT",
      "OTHER"
    ],
    default: "OTHER"
  },
  description: { type: String, trim: true, default: "" },
  status: statusField
}, baseOptions);

module.exports = mongoose.models.AssignmentClass || model("AssignmentClass", AssignmentClassSchema);

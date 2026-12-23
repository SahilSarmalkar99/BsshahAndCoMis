const mongoose = require("mongoose");
const { Schema, model } = mongoose;
const { baseOptions, statusField } = require("./schemaOptions");

// A client can have multiple contact persons.
const ContactPersonSchema = new Schema({
  name: { type: String, required: true, trim: true },
  mobileNo: { type: String, trim: true, default: "" },
  email: { type: String, trim: true, lowercase: true, default: "" },
  designation: { type: String, trim: true, default: "" }
});

const ClientSchema = new Schema({
  name: { type: String, required: true, trim: true, index: true },
  clientType: {
    type: Schema.Types.ObjectId,
    ref: "ClientType",
    required: true,
    index: true
  },
  status: statusField,
  address: { type: String, trim: true, default: "" },
  state: { type: Schema.Types.ObjectId, ref: "State", default: null },
  registrationCertificateNo: { type: String, trim: true, uppercase: true, default: "" },
  contactNo: { type: String, trim: true, default: "" },
  email: { type: String, trim: true, lowercase: true, default: "" },
  gstNo: { type: String, trim: true, uppercase: true, default: "", maxlength: 15, index: true },
  panNo: { type: String, trim: true, uppercase: true, default: "", maxlength: 10, index: true },
  dateOfBirth: { type: Date, default: null },
  dateOfIncorporation: { type: Date, default: null },
  documentProofPath: { type: String, trim: true, default: "" },
  contactPersons: { type: [ContactPersonSchema], default: [] },
  remarks: { type: String, trim: true, default: "" }
}, baseOptions);

ClientSchema.index({ name: 1, clientType: 1 }, { unique: true });

module.exports = mongoose.models.Client || model("Client", ClientSchema);

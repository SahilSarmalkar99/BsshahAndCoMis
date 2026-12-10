const mongoose = require("mongoose");
const SequenceSchema = new mongoose.Schema({ _id: String, value: { type: Number, default: 0 } }, { versionKey: false });
module.exports = mongoose.models.Sequence || mongoose.model("Sequence", SequenceSchema);

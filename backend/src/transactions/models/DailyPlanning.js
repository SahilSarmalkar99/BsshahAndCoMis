const mongoose = require("mongoose");
const { Schema } = mongoose;
const DailyPlanningSchema = new Schema({
  employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
  workDate: { type: Date, required: true, index: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  task: { type: String, required: true, trim: true },
  department: { type: Schema.Types.ObjectId, ref: "Department", required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });
DailyPlanningSchema.index({ employee: 1, workDate: 1 }, { unique: true });
module.exports = mongoose.models.DailyPlanning || mongoose.model("DailyPlanning", DailyPlanningSchema);

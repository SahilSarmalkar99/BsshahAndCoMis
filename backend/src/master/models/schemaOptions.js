const baseOptions = {
  timestamps: true,
  versionKey: false,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
};

const statusField = {
  type: String,
  enum: ["ACTIVE", "INACTIVE"],
  default: "ACTIVE",
  index: true
};

module.exports = { baseOptions, statusField };

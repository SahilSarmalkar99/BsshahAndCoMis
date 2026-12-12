const TransactionRecord = require("../models/TransactionRecord");
const Employee = require("../../master/models/employeeSchema");
const asyncHandler = require("../../utils/asyncHandler");
const { TRANSACTION_MODULES } = require("../../config/masterPermissions");
const Sequence = require("../models/Sequence");
const allowedTypes = new Set(TRANSACTION_MODULES.map((item) => item.key));

function validateType(type) {
  return allowedTypes.has(type);
}

function scopedPayload(body, type, userId, isCreate = false) {
  const allowed = ["referenceNo", "title", "transactionDate", "client", "employee", "fromDate", "toDate", "amount", "description", "remarks", "status", "assignmentSeries", "personName", "assignmentType", "subAssignment", "assignmentClass", "financialYear", "assessmentYear", "responsiblePartner", "responsibleManager", "chargeable", "chargeMode", "scheduledDate", "estimatedHours", "resourceEstimates", "dateOfSign", "dateOfUpload", "udinAckNo", "completionEntries", "completed", "completionDate", "completionTime", "closingRemarks"];
  const payload = {};
  for (const key of allowed) {
    if (body[key] !== undefined) payload[key] = body[key];
  }
  payload.transactionType = type;
  payload.updatedBy = userId;
  if (isCreate) payload.createdBy = userId;
  return payload;
}

exports.list = asyncHandler(async (req, res) => {
  const { transactionType } = req.params;
  if (!validateType(transactionType)) return res.status(404).json({ success: false, message: "Transaction section not found" });
  const { search = "", status = "ALL", page = 1, limit = 100 } = req.query;
  const query = { transactionType };
  if (status !== "ALL") query.status = status;
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: "i" } },
      { referenceNo: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } }
    ];
  }
  const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
  const pageSize = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 200);
  const [data, total] = await Promise.all([
    TransactionRecord.find(query).populate("client", "name contactPersons").populate("employee", "name").populate("assignmentClass", "name").sort({ createdAt: -1 }).skip((pageNumber - 1) * pageSize).limit(pageSize),
    TransactionRecord.countDocuments(query)
  ]);
  res.json({ success: true, data, pagination: { page: pageNumber, limit: pageSize, total, pages: Math.ceil(total / pageSize) } });
});

exports.create = asyncHandler(async (req, res) => {
  const { transactionType } = req.params;
  if (!validateType(transactionType)) return res.status(404).json({ success: false, message: "Transaction section not found" });
  if (!String(req.body.title || "").trim()) return res.status(400).json({ success: false, message: "Title is required" });
  const payload = scopedPayload(req.body, transactionType, req.user._id, true);
  if (transactionType === "assignment-registration") {
    const year = new Date(payload.transactionDate || Date.now()).getFullYear();
    const sequence = await Sequence.findOneAndUpdate({ _id: `assignment-registration-${year}` }, { $inc: { value: 1 } }, { new: true, upsert: true, setDefaultsOnInsert: true });
    payload.assignmentYear = year;
    payload.assignmentNumber = sequence.value;
    payload.referenceNo = `${year}ASGN/${String(sequence.value).padStart(6, "0")}`;
    payload.title = payload.title || `${payload.assignmentType || "Assignment"}${payload.subAssignment ? ` - ${payload.subAssignment}` : ""}`;
    payload.status = "PENDING";
  }
  // Regular employee accounts do not need Employee-master read permission merely
  // to create a transaction. Resolve their own Employee record from the login email.
  if (req.user.role === "EMPLOYEE") {
    const linkedEmployee = req.user.email
      ? await Employee.findOne({ email: String(req.user.email).toLowerCase().trim(), status: "ACTIVE" }).select("_id")
      : null;
    payload.employee = linkedEmployee?._id || null;
  }
  const data = await TransactionRecord.create(payload);
  res.status(201).json({ success: true, message: "Transaction created", data });
});

exports.update = asyncHandler(async (req, res) => {
  const { transactionType, id } = req.params;
  if (!validateType(transactionType)) return res.status(404).json({ success: false, message: "Transaction section not found" });
  const updatePayload = scopedPayload(req.body, transactionType, req.user._id);
  if (transactionType === "assignment-closing-opening") {
    updatePayload.status = req.body.completed ? "CLOSED" : "OPEN";
  }
  const data = await TransactionRecord.findOneAndUpdate(
    { _id: id, transactionType },
    { $set: updatePayload },
    { new: true, runValidators: true }
  );
  if (!data) return res.status(404).json({ success: false, message: "Transaction not found" });
  res.json({ success: true, message: "Transaction updated", data });
});

exports.archive = asyncHandler(async (req, res) => {
  const { transactionType, id } = req.params;
  if (!validateType(transactionType)) return res.status(404).json({ success: false, message: "Transaction section not found" });
  const data = await TransactionRecord.findOneAndUpdate(
    { _id: id, transactionType },
    { $set: { status: "CANCELLED", updatedBy: req.user._id } },
    { new: true }
  );
  if (!data) return res.status(404).json({ success: false, message: "Transaction not found" });
  res.json({ success: true, message: "Transaction cancelled", data });
});

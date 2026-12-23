const TransactionRecord = require("../models/TransactionRecord");
const Employee = require("../../master/models/employeeSchema");
const Client = require("../../master/models/clientSchema");
const asyncHandler = require("../../utils/asyncHandler");
const { TRANSACTION_MODULES } = require("../../config/masterPermissions");
const Sequence = require("../models/Sequence");
const DailyTimeSheet = require("../models/DailyTimeSheet");
const allowedTypes = new Set(TRANSACTION_MODULES.map((item) => item.key));

function validateType(type) {
  return allowedTypes.has(type);
}

function scopedPayload(body, type, userId, isCreate = false) {
  const allowed = ["referenceNo", "title", "transactionDate", "client", "employee", "fromDate", "toDate", "amount", "description", "remarks", "status", "assignmentSeries", "personName", "assignmentType", "subAssignment", "activityId", "subActivityId", "billingEntity", "interimBill", "billingFrequency", "assignmentClass", "financialYear", "assessmentYear", "responsiblePartner", "responsibleManager", "chargeable", "chargeMode", "scheduledDate", "estimatedHours", "resourceEstimates", "dateOfSign", "dateOfUpload", "udinAckNo", "completionEntries", "completed", "completionDate", "completionTime", "closingRemarks", "payToType", "thirdParty", "assignment", "voucherLines", "paymentMode", "chequeNo", "bankName", "transactionReference", "paymentTransactionDate", "totalAmount", "serviceAmount", "billingProofPath", "voucherProofPath", "travelDetails", "billCopy", "currencyCode", "sacCode", "sacDescription", "gstRate", "paymentDue", "poNumber", "poDate", "placeOfSupply", "narration", "tdsRate", "tdsCertificateNo", "authorisedBy", "billingLines", "billingActivity", "billingSubActivity", "outOfPocketExpense", "outOfPocketDetails", "outOfPocketVoucherNos", "manualOutOfPocketLines", "taxBreakdown", "taxableAmount", "tdsAmount", "amountReceivable", "netAmount"];
  const payload = {};
  for (const key of allowed) {
    if (body[key] !== undefined) payload[key] = body[key];
  }
  // Normalise optional ObjectId references before Mongoose receives the payload.
  // HTML selects commonly submit an empty string for an unselected reference.
  if (type === "expense-voucher") {
    const payToType = String(payload.payToType || "EMPLOYEE").toUpperCase();
    payload.payToType = payToType;
    payload.employee = payToType === "EMPLOYEE" ? (payload.employee || null) : null;
    payload.thirdParty = payToType === "THIRD_PARTY" ? (payload.thirdParty || null) : null;
    payload.assignment = payload.assignment || null;
    payload.voucherLines = (Array.isArray(payload.voucherLines) ? payload.voucherLines : []).map((line) => ({
      ...line,
      accountHead: line.accountHead || null,
      customer: line.customer || null
    }));
    payload.travelDetails = (Array.isArray(payload.travelDetails) ? payload.travelDetails : []).map((line) => ({
      ...line,
      client: line.client || null
    }));
  }
  payload.transactionType = type;
  payload.updatedBy = userId;
  if (isCreate) payload.createdBy = userId;
  return payload;
}


exports.nextAssignmentNumber = asyncHandler(async (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const type = String(req.params.transactionType || "");
  const isBilling = type === "billing";
  const sequenceKey = isBilling ? `billing-${year}` : `assignment-registration-${year}`;
  const sequence = await Sequence.findById(sequenceKey).lean();
  const latest = isBilling ? await TransactionRecord.findOne({ transactionType: "billing", billYear: year }).sort({ billNumber: -1 }).select("billNumber").lean() : null;
  const nextNumber = Math.max(Number(sequence?.value || 0), Number(latest?.billNumber || 0)) + 1;
  const referenceNo = isBilling
    ? `${year}BILL/${String(nextNumber).padStart(6, "0")}`
    : `${year}ASGN/${String(nextNumber).padStart(6, "0")}`;
  res.json({ success: true, data: { year, number: nextNumber, referenceNo } });
});

exports.list = asyncHandler(async (req, res) => {
  const { transactionType } = req.params;
  if (!validateType(transactionType)) return res.status(404).json({ success: false, message: "Transaction section not found" });
  const { search = "", status = "ALL", page = 1, limit = 100 } = req.query;
  const isAssignmentRegister = ["assignment-registration", "assignment-closing-opening"].includes(transactionType);
  const query = isAssignmentRegister
    ? { transactionType: { $in: ["assignment-registration", "assignment-closing-opening"] } }
    : { transactionType };
  if (status !== "ALL") query.status = status;
  if (transactionType === "expense-voucher-approval") { query.transactionType = "expense-voucher"; query.status = "PENDING"; }
  else if (transactionType === "expense-voucher" && req.user.role === "EMPLOYEE") query.createdBy = req.user._id;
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
    TransactionRecord.find(query).populate({path:"client",select:"name contactPersons panNo gstNo address state clientType",populate:[{path:"state",select:"name"},{path:"clientType",select:"name"}]}).populate("client.state", "name").populate("employee", "name").populate("thirdParty", "name supplierCode").populate("voucherLines.accountHead", "name code").populate("voucherLines.customer", "name").populate("travelDetails.client", "name").populate("voucherApprovedBy", "name").populate("assignmentClass", "name").populate("assignment", "referenceNo title assignmentType assessmentYear").populate("billingLines.employee", "name").populate("assignmentStatusHistory.changedBy", "name email").sort({ createdAt: -1 }).skip((pageNumber - 1) * pageSize).limit(pageSize),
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
    const sequenceKey = `assignment-registration-${year}`;
    const latestExisting = await TransactionRecord.findOne({
      transactionType: { $in: ["assignment-registration", "assignment-closing-opening"] },
      assignmentYear: year
    }).sort({ assignmentNumber: -1 }).select("assignmentNumber").lean();
    // Keep the counter at least as high as the highest assignment already in the database.
    // The following atomic increment guarantees concurrent registrations receive unique consecutive numbers.
    try {
      await Sequence.updateOne({ _id: sequenceKey }, { $max: { value: Number(latestExisting?.assignmentNumber || 0) } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      await Sequence.updateOne({ _id: sequenceKey }, { $max: { value: Number(latestExisting?.assignmentNumber || 0) } });
    }
    const sequence = await Sequence.findOneAndUpdate({ _id: sequenceKey }, { $inc: { value: 1 } }, { new: true, upsert: true, setDefaultsOnInsert: true });
    payload.assignmentYear = year;
    payload.assignmentNumber = sequence.value;
    payload.referenceNo = `${year}ASGN/${String(sequence.value).padStart(6, "0")}`;
    payload.title = payload.title || `${payload.assignmentType || "Assignment"}${payload.subAssignment ? ` - ${payload.subAssignment}` : ""}`;
    payload.status = "PENDING";
  }
  if (transactionType === "expense-voucher") {
    const year = new Date(payload.transactionDate || Date.now()).getFullYear();
    const sequence = await Sequence.findOneAndUpdate(
      { _id: `expense-voucher-${year}` },
      { $inc: { value: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    payload.voucherYear = year;
    payload.voucherNumber = sequence.value;
    payload.referenceNo = `${year}EXPN/${String(sequence.value).padStart(6, "0")}`;
    payload.title = `Expense Voucher ${payload.referenceNo}`;
    payload.totalAmount = (payload.voucherLines || []).reduce((sum, line) => sum + Number(line.amount || 0), 0);
    payload.amount = payload.totalAmount;
    payload.status = "PENDING";
    if (!payload.voucherLines?.length) return res.status(400).json({ success: false, message: "Add at least one expense line." });
    if (req.user.role === "EMPLOYEE" && payload.payToType === "EMPLOYEE") {
      const ownEmployee = req.user.email
        ? await Employee.findOne({ email: String(req.user.email).toLowerCase().trim(), status: "ACTIVE" }).select("_id")
        : null;
      payload.employee = ownEmployee?._id || null;
    }
    if (payload.payToType === "EMPLOYEE" && !payload.employee) return res.status(400).json({ success: false, message: "Select an employee." });
    if (payload.payToType === "THIRD_PARTY" && !payload.thirdParty) return res.status(400).json({ success: false, message: "Select a third party." });
    if (payload.paymentMode === "CHEQUE" && !String(payload.chequeNo || "").trim()) return res.status(400).json({ success: false, message: "Cheque number is required for cheque payments." });
  }
  if (transactionType === "billing") {
    payload.interimBill = Boolean(req.body.interimBill);
    payload.billingFrequency = ["MONTHLY", "QUARTERLY", "CUSTOM"].includes(String(req.body.billingFrequency||"CUSTOM").toUpperCase()) ? String(req.body.billingFrequency||"CUSTOM").toUpperCase() : "CUSTOM";
    if (!payload.client || !payload.assignment) return res.status(400).json({ success:false, message:"Select a client and assignment before generating a bill." });
    const year = new Date(payload.transactionDate || Date.now()).getFullYear();
    const sequenceKey = `billing-${year}`;
    const latestBill = await TransactionRecord.findOne({ transactionType:"billing", billYear:year }).sort({ billNumber:-1 }).select("billNumber").lean();
    try { await Sequence.updateOne({ _id:sequenceKey }, { $max:{ value:Number(latestBill?.billNumber || 0) } }, { upsert:true }); }
    catch (error) { if (error.code !== 11000) throw error; await Sequence.updateOne({ _id:sequenceKey }, { $max:{ value:Number(latestBill?.billNumber || 0) } }); }
    const sequence = await Sequence.findOneAndUpdate({ _id:sequenceKey }, { $inc:{value:1} }, { new:true, upsert:true, setDefaultsOnInsert:true });
    payload.billYear = year; payload.billNumber = sequence.value;
    payload.referenceNo = `${year}BILL/${String(sequence.value).padStart(6,"0")}`;
    payload.title = `Billing ${payload.referenceNo}`;
    const assignment = await TransactionRecord.findOne({ _id:payload.assignment, transactionType:{ $in:["assignment-registration","assignment-closing-opening"] }, status:{ $in:["APPROVED","OPEN","ASSIGNED","CLOSED"] } });
    if (!assignment) return res.status(400).json({ success:false, message:"The selected assignment is not available for billing." });
    const Client = require("../../master/models/clientSchema");
    const [assignmentClient, billClient] = await Promise.all([Client.findById(assignment.client).select("clientType"), Client.findById(payload.client).select("clientType")]);
    if (!assignmentClient || !billClient || (String(assignment.client) !== String(payload.client) && String(assignmentClient.clientType) !== String(billClient.clientType))) return res.status(400).json({ success:false, message:"Billing entity must be the assignment client or another client in the same Group Company." });
    payload.billingEntity = payload.client;
    const from = new Date(payload.fromDate || payload.transactionDate); from.setHours(0,0,0,0);
    const to = new Date(payload.toDate || payload.transactionDate); to.setHours(23,59,59,999);
    const sheets = await DailyTimeSheet.find({ status:"APPROVED", workDate:{ $gte:from, $lte:to }, "entries.assignment":payload.assignment }).populate("employee","name");
    const priorBills = await TransactionRecord.find({ transactionType:"billing", assignment:payload.assignment }).select("billingLines.sourceEntryId");
    const alreadyBilled = new Set(priorBills.flatMap(b=>(b.billingLines||[]).map(l=>String(l.sourceEntryId||""))).filter(Boolean));
    const submittedLines = Array.isArray(req.body.billingLines) ? req.body.billingLines : [];
    const generatedLines=[];
    for (const sheet of sheets) for (const entry of sheet.entries) {
      if (String(entry.assignment||"")===String(payload.assignment) && entry.billingType==="BILLABLE" && !alreadyBilled.has(String(entry._id))) {
        generatedLines.push({ date:sheet.workDate, employee:sheet.employee?._id||null, executiveName:sheet.employee?.name||"", fromTime:entry.fromTime, toTime:entry.toTime, totalHours:Number(entry.hours||0), rate:0, amount:0, workDetails:entry.workDetails||"", sourceTimeSheet:sheet._id, sourceEntryId:entry._id, fixedCharge:false });
      }
    }
    const fixed = submittedLines.filter(x=>x.fixedCharge).map(x=>({date:x.date||payload.transactionDate,executiveName:String(x.executiveName||"FIXED CHARGES"),totalHours:Number(x.totalHours||0),rate:Number(x.rate||0),amount:Number(x.amount||0),workDetails:String(x.workDetails||""),fixedCharge:true}));
    if (Number(req.body.serviceAmount || 0) > 0) fixed.push({date:payload.transactionDate,executiveName:"SERVICE AMOUNT",totalHours:0,rate:0,amount:Number(req.body.serviceAmount),workDetails:"Service amount entered by billing team",fixedCharge:true});
    payload.billingLines = [...generatedLines.map(line=>{ const match=submittedLines.find(x=>String(x.sourceEntryId||"")===String(line.sourceEntryId)); const rate=Number(match?.rate||0); return {...line,rate,amount:Number((line.totalHours*rate).toFixed(2))}; }),...fixed];
    const serviceAmount = payload.billingLines.reduce((sum,line)=>sum+Number(line.amount||0),0);
    const priorExpenseBills = await TransactionRecord.find({transactionType:"billing",assignment:payload.assignment}).select("outOfPocketDetails.voucherNo");
    const alreadyBilledVouchers = new Set(priorExpenseBills.flatMap(b=>(b.outOfPocketDetails||[]).map(x=>x.voucherNo)).filter(Boolean));
    const expenseQuery = { transactionType:"expense-voucher", status:"APPROVED", assignment:payload.assignment, transactionDate:{ $gte:from, $lte:to }, referenceNo:{$nin:[...alreadyBilledVouchers]} };
    if (Array.isArray(req.body.outOfPocketVoucherNos)) expenseQuery.referenceNo = { $in:req.body.outOfPocketVoucherNos.filter(x=>!alreadyBilledVouchers.has(x)) };
    const expenses = await TransactionRecord.find(expenseQuery).populate("employee","name").populate("thirdParty","name").populate("voucherLines.accountHead","name");
    const automaticDetails = expenses.flatMap(v => (v.voucherLines||[]).map(line=>({voucherNo:v.referenceNo,voucherDate:v.transactionDate,payee:v.payToType==="THIRD_PARTY"?v.thirdParty?.name:v.employee?.name,accountHead:line.accountHead?.name||"",amount:Number(line.amount||0),narration:line.narration||""})));
    const manualDetails = (Array.isArray(req.body.manualOutOfPocketLines)?req.body.manualOutOfPocketLines:[]).map(line=>({voucherNo:"MANUAL",voucherDate:payload.transactionDate,payee:String(line.payee||""),accountHead:String(line.accountHead||"Manual expense"),amount:Math.max(0,Number(line.amount||0)),narration:String(line.narration||"")}));
    payload.outOfPocketDetails = [...automaticDetails,...manualDetails];
    const outOfPocket = Number(payload.outOfPocketDetails.reduce((sum,line)=>sum+Number(line.amount||0),0).toFixed(2));
    payload.outOfPocketExpense = outOfPocket; payload.assignmentClosedByBilling = !payload.interimBill; payload.taxableAmount = Number((serviceAmount+outOfPocket).toFixed(2));
    const clientRecord = payload.client ? await Client.findById(payload.client).populate("state", "name gstStateCode").lean() : null;
    const placeOfSupply = String(payload.placeOfSupply || clientRecord?.state?.name || "").trim();
    if (placeOfSupply) payload.placeOfSupply = placeOfSupply;
    // B.S. Shah & Co. is registered in Maharashtra: determine GST treatment
    // from the selected client's place of supply, not a manually chosen tax type.
    const interState = Boolean(placeOfSupply) && placeOfSupply.toLowerCase() !== "maharashtra";
    const gst = Number(payload.gstRate||0); const tax = Number((payload.taxableAmount*gst/100).toFixed(2));
    payload.taxBreakdown = interState
      ? [{name:"IGST",rate:gst,amount:tax}]
      : [{name:"CGST",rate:Number((gst/2).toFixed(2)),amount:Number((tax/2).toFixed(2))},{name:"SGST",rate:Number((gst/2).toFixed(2)),amount:Number((tax/2).toFixed(2))}];
    payload.amount = serviceAmount; payload.totalAmount = serviceAmount;
    payload.tdsAmount = Number((payload.taxableAmount*Number(payload.tdsRate||0)/100).toFixed(2));
    payload.amountReceivable = Number((payload.taxableAmount+tax).toFixed(2));
    payload.netAmount = Number((payload.amountReceivable-payload.tdsAmount).toFixed(2));
    payload.status = "APPROVED";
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
  if (transactionType === "billing") {
    if (!payload.interimBill) {
      await TransactionRecord.updateOne({ _id:payload.assignment, transactionType:{ $in:["assignment-registration","assignment-closing-opening"] }, status:{ $ne:"CANCELLED" } }, { $set:{ status:"CLOSED", completed:true, completionDate:new Date(), completionTime:new Date().toTimeString().slice(0,5), closingRemarks:`Automatically closed after final bill ${payload.referenceNo} was generated.`, assignmentClosedByBilling:true, updatedBy:req.user._id } });
    }
    data.assignmentClosedByBilling = !payload.interimBill;
  }
  res.status(201).json({ success: true, message: "Transaction created", data });
});

exports.update = asyncHandler(async (req, res) => {
  const { transactionType, id } = req.params;
  if (!validateType(transactionType)) return res.status(404).json({ success: false, message: "Transaction section not found" });
  const updatePayload = scopedPayload(req.body, transactionType, req.user._id);
  if (transactionType === "expense-voucher") {
    if (updatePayload.payToType === "EMPLOYEE" && !updatePayload.employee && req.user.role !== "EMPLOYEE") return res.status(400).json({ success: false, message: "Select an employee." });
    if (updatePayload.payToType === "THIRD_PARTY" && !updatePayload.thirdParty) return res.status(400).json({ success: false, message: "Select a third party." });
  }
  const targetTransactionType = transactionType === "assignment-closing-opening" ? "assignment-registration" : transactionType;
  // The lifecycle route is only a view over assignment-registration records.
  // Never persist its route key as the record's transactionType.
  updatePayload.transactionType = targetTransactionType;
  if (transactionType === "assignment-closing-opening") {
    const nextStatus = String(req.body.status || "").toUpperCase();
    const narration = String(req.body.closingRemarks || "").trim();
    if (!["OPEN", "CLOSED"].includes(nextStatus)) return res.status(400).json({ success: false, message: "Choose Open or Closed." });
    if (!narration) return res.status(400).json({ success: false, message: "Narration is required to change assignment status." });
    updatePayload.status = nextStatus;
    updatePayload.completed = nextStatus === "CLOSED";
    updatePayload.closingRemarks = narration;
    updatePayload.completionDate = nextStatus === "CLOSED" ? new Date() : null;
    updatePayload.completionTime = nextStatus === "CLOSED" ? new Date().toTimeString().slice(0,5) : "";
  }
  const updateOperation = { $set: updatePayload };
  if (transactionType === "assignment-closing-opening") updateOperation.$push = { assignmentStatusHistory: { status: updatePayload.status, narration: updatePayload.closingRemarks, changedBy: req.user._id, changedAt: new Date() } };
  const data = await TransactionRecord.findOneAndUpdate(
    { _id: id, transactionType: transactionType === "assignment-closing-opening"
        ? { $in: ["assignment-registration", "assignment-closing-opening"] }
        : targetTransactionType,
      ...(transactionType === "expense-voucher" ? { status: "PENDING" } : {}) },
    updateOperation,
    { new: true, runValidators: true }
  ).populate("assignmentStatusHistory.changedBy", "name email");
  if (!data) return res.status(404).json({ success: false, message: "Transaction not found" });
  res.json({ success: true, message: "Transaction updated", data });
});

exports.changeBillingEntity = asyncHandler(async (req, res) => {
  const bill = await TransactionRecord.findOne({ _id:req.params.id, transactionType:"billing" });
  if (!bill) return res.status(404).json({ success:false, message:"Bill not found." });
  if (bill.status === "CANCELLED") return res.status(400).json({ success:false, message:"A cancelled bill cannot be changed." });
  const newEntityId = String(req.body.billingEntity || req.body.client || "").trim();
  if (!newEntityId) return res.status(400).json({ success:false, message:"Select the billing entity." });
  if (String(bill.billingEntity || bill.client || "") === newEntityId) return res.json({ success:true, data:bill, message:"The selected entity is already assigned." });
  const Client = require("../../master/models/clientSchema");
  const assignment = await TransactionRecord.findById(bill.assignment).select("client").lean();
  const [assignmentClient, newClient] = await Promise.all([
    Client.findById(assignment?.client).select("clientType"),
    Client.findById(newEntityId).select("name clientType")
  ]);
  if (!newClient || !assignmentClient || !assignmentClient.clientType || String(assignmentClient.clientType) !== String(newClient.clientType)) {
    return res.status(400).json({ success:false, message:"Choose an entity from the same Group Company as the assignment client." });
  }
  const oldEntity = bill.billingEntity || bill.client || null;
  const narrationSnapshot = String(bill.narration || bill.description || "");
  bill.billingAuditHistory.push({ action:"ENTITY_CHANGED", oldEntity, newEntity:newEntityId, narration:narrationSnapshot, changedBy:req.user._id, changedAt:new Date() });
  bill.billingEntity = newEntityId;
  bill.client = newEntityId;
  bill.updatedBy = req.user._id;
  await bill.save();
  const updated = await TransactionRecord.findById(bill._id).populate("client","name clientType").populate("billingEntity","name").populate("billingAuditHistory.changedBy","name email");
  res.json({ success:true, message:"Billing entity updated. Narration was retained.", data:updated });
});

exports.cancelBilling = asyncHandler(async (req, res) => {
  const bill = await TransactionRecord.findOne({ _id:req.params.id, transactionType:"billing" });
  if (!bill) return res.status(404).json({ success:false, message:"Bill not found." });
  if (bill.status === "CANCELLED") return res.status(400).json({ success:false, message:"This bill is already cancelled." });
  const reason = String(req.body.reason || "").trim();
  if (!reason) return res.status(400).json({ success:false, message:"Enter a cancellation reason for the audit trail." });
  bill.billingAuditHistory.push({ action:"BILL_CANCELLED", oldEntity:bill.billingEntity || bill.client || null, newEntity:bill.billingEntity || bill.client || null, narration:String(bill.narration || bill.description || ""), reason, changedBy:req.user._id, changedAt:new Date() });
  bill.status = "CANCELLED";
  bill.billingCancelledAt = new Date();
  bill.billingCancelledBy = req.user._id;
  bill.billingCancellationReason = reason;
  bill.updatedBy = req.user._id;
  await bill.save();
  res.json({ success:true, message:"Bill cancelled and retained in the register for audit.", data:bill });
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

exports.reviewExpenseVoucher = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const decision = String(req.body.decision || "").toUpperCase();
  if (!["APPROVED", "REJECTED"].includes(decision)) {
    return res.status(400).json({ success: false, message: "Choose approve or reject." });
  }
  const data = await TransactionRecord.findOne({ _id: id, transactionType: "expense-voucher", status: "PENDING" });
  if (!data) return res.status(404).json({ success: false, message: "Pending expense voucher not found." });
  data.status = decision;
  data.approvalStatus = decision;
  data.approvalRemarks = String(req.body.remarks || "").trim();
  data.voucherApprovedBy = req.user._id;
  data.voucherApprovedAt = new Date();
  data.approvedBy = req.user._id;
  data.approvedAt = new Date();
  data.updatedBy = req.user._id;
  await data.save();
  res.json({ success: true, message: `Expense voucher ${decision.toLowerCase()}.`, data });
});

exports.billingSources = asyncHandler(async(req,res)=>{
  const assignments = await TransactionRecord.find({ transactionType:{ $in:["assignment-registration","assignment-closing-opening"] }, status:{ $in:["APPROVED","OPEN","ASSIGNED","CLOSED"] } }).populate({path:"client",select:"name address panNo gstNo state clientType",populate:[{path:"state",select:"name"},{path:"clientType",select:"name"}]}).populate("responsiblePartner","name").populate("assignmentClass","name").sort({createdAt:-1});
  const timeSheets = await DailyTimeSheet.find({status:"APPROVED"}).populate("employee","name").sort({workDate:1});
  const expenses = await TransactionRecord.find({transactionType:"expense-voucher",status:"APPROVED",assignment:{$ne:null}}).populate("assignment","referenceNo").sort({transactionDate:1});
  res.json({success:true,data:{assignments,timeSheets,expenses}});
});

exports.listBillingNarrations = asyncHandler(async (req, res) => {
  const BillingNarrationTemplate = require("../models/BillingNarrationTemplate");
  const data = await BillingNarrationTemplate.find({ active: true }).sort({ title: 1 }).lean();
  res.json({ success: true, data });
});

exports.createBillingNarration = asyncHandler(async (req, res) => {
  if (!["ADMIN", "PARTNER"].includes(String(req.user.role || "").toUpperCase())) {
    return res.status(403).json({ success: false, message: "Only an authorised billing authority can add standard narrations." });
  }
  const title = String(req.body.title || "").trim();
  const text = String(req.body.text || "").trim();
  if (!title || !text) return res.status(400).json({ success: false, message: "Narration title and text are required." });
  const BillingNarrationTemplate = require("../models/BillingNarrationTemplate");
  const data = await BillingNarrationTemplate.create({ title, text, createdBy: req.user._id });
  res.status(201).json({ success: true, data });
});

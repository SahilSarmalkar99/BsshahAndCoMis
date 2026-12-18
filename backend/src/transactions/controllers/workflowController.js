const mongoose = require("mongoose");
const TransactionRecord = require("../models/TransactionRecord");
const DailyPlanning = require("../models/DailyPlanning");
const LeaveApplication = require("../models/LeaveApplication");
const Sequence = require("../models/Sequence");
const OvertimeRequest = require("../models/OvertimeRequest");
const DailyTimeSheet = require("../models/DailyTimeSheet");
const PreviousTimeSheetRequest = require("../models/PreviousTimeSheetRequest");
const Employee = require("../../master/models/employeeSchema");
const Department = require("../../master/models/departmentSchema");
const Client = require("../../master/models/clientSchema");
const asyncHandler = require("../../utils/asyncHandler");

const isReviewer = (user) => {
  if (!user) return false;
  if (["ADMIN", "PARTNER"].includes(user.role)) return true;
  // HR is commonly configured as an Employee login with explicit Leave
  // Approval permissions rather than a separate HR role.
  const permission = (user.permissions || []).find((item) => item.module === "leave-approval");
  return Boolean(permission?.actions?.includes("update"));
};
async function currentEmployee(user) {
  if (user.employeeId) {
    const linked = await Employee.findById(user.employeeId)
      .populate("designation", "name").populate("department", "name");
    if (linked) return linked;
  }
  const email = String(user.email || "").trim().toLowerCase();
  let employee = email
    ? await Employee.findOne({ email }).populate("designation", "name").populate("department", "name")
    : null;
  if (employee) return employee;

  // Some older Employee master records were created before the login email
  // was added. Fall back only when the account name matches exactly one
  // Employee master record; never guess between duplicate names.
  const name = String(user.name || "").trim();
  if (name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = await Employee.find({ name: new RegExp(`^${escaped}$`, "i") })
      .limit(2).populate("designation", "name").populate("department", "name");
    if (matches.length === 1) return matches[0];
  }
  return null;
}

async function employeeForSubmission(user) {
  // Admins may not have an Employee master record because their login is
  // created independently. Create/link one automatically so workflow
  // documents can retain their required Employee reference.
  if (!["ADMIN", "PARTNER"].includes(user.role)) return currentEmployee(user);

  const User = mongoose.model("User");
  let employee = null;

  if (user.employeeId) {
    employee = await Employee.findById(user.employeeId);
  }
  if (!employee && user.email) {
    employee = await Employee.findOne({ email: String(user.email).trim().toLowerCase() });
  }
  if (!employee && user.name) {
    const escaped = String(user.name).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = await Employee.find({ name: new RegExp(`^${escaped}$`, "i") }).limit(2);
    if (matches.length === 1) employee = matches[0];
  }

  if (!employee) {
    const suffix = String(user._id).slice(-8).toUpperCase();
    employee = await Employee.create({
      name: user.name,
      email: String(user.email || "").trim().toLowerCase(),
      employeeCode: `${user.role === "ADMIN" ? "ADM" : "PTR"}-${suffix}`,
      status: "ACTIVE"
    });
  }

  if (!user.employeeId || String(user.employeeId) !== String(employee._id)) {
    await User.updateOne({ _id: user._id }, { $set: { employeeId: employee._id } });
    user.employeeId = employee._id;
  }

  return employee;
}
function deny(res) { return res.status(403).json({ success: false, message: "You are not allowed to perform this action." }); }

exports.assignmentApprovalList = asyncHandler(async (req,res) => {
  if (!isReviewer(req.user)) return deny(res);
  const data = await TransactionRecord.find({ transactionType:{ $in:["assignment-registration","assignment-closing-opening"] }, approvalStatus:"PENDING" })
    .populate("client","name state contactPersons registrationCertificateNo")
    .populate("employee","name employeeCode")
    .populate("activityId","name category")
    .populate("subActivityId","name category")
    .populate("assignmentClass","name")
    .populate("responsiblePartner","name email")
    .populate("responsibleManager","name email")
    .populate("createdBy","name email")
    .sort({createdAt:1});
  res.json({success:true,data});
});
exports.reviewAssignment = asyncHandler(async (req,res) => {
  if (!isReviewer(req.user)) return deny(res);
  const { decision, remarks="" } = req.body;
  if (!["APPROVED","REJECTED"].includes(decision)) return res.status(400).json({success:false,message:"Choose approve or reject."});
  const candidate = await TransactionRecord.findOne({_id:req.params.id,transactionType:{ $in:["assignment-registration","assignment-closing-opening"] },approvalStatus:"PENDING"}).populate("assignmentClass","category code name");
  if (!candidate) return res.status(404).json({success:false,message:"Pending assignment not found."});
  const isFoc = String(candidate.assignmentClass?.category||"").toUpperCase()==="FOC" ||
    String(candidate.assignmentClass?.code||"").toUpperCase()==="FOC" ||
    String(candidate.assignmentClass?.name||"").toUpperCase().includes("FOC");
  candidate.approvalStatus = decision;
  candidate.approvalRemarks = String(remarks||"");
  candidate.approvedBy = req.user._id;
  candidate.approvedAt = new Date();
  candidate.status = decision === "APPROVED" && isFoc ? "CLOSED" : decision;
  if (decision === "APPROVED" && isFoc) {
    candidate.completed = true;
    candidate.completionDate = new Date();
    candidate.completionTime = new Date().toTimeString().slice(0,5);
    candidate.closingRemarks = "Automatically closed because this is a FOC assignment.";
    candidate.allotmentStatus = "ASSIGNED";
    candidate.assignmentStatusHistory = candidate.assignmentStatusHistory || [];
    candidate.assignmentStatusHistory.push({status:"CLOSED",narration:"Automatically closed after approval: FOC assignment.",changedBy:req.user._id,changedAt:new Date()});
  }
  await candidate.save();
  const data = candidate;
  if(!data) return res.status(404).json({success:false,message:"Pending assignment not found."});
  res.json({success:true,data});
});
exports.approvedAssignments = asyncHandler(async(req,res)=>{
  if(!isReviewer(req.user)) return deny(res);
  const data=await TransactionRecord.find({transactionType:{ $in:["assignment-registration","assignment-closing-opening"] },approvalStatus:"APPROVED",allotmentStatus:"UNASSIGNED"})
    .populate("client","name").populate("employee","name").populate("responsiblePartner","name email").sort({approvedAt:1});
  res.json({success:true,data});
});
exports.allotAssignment = asyncHandler(async(req,res)=>{
  if(!isReviewer(req.user)) return deny(res);
  const {partnerId}=req.body;
  if(!mongoose.isValidObjectId(partnerId)) return res.status(400).json({success:false,message:"Select a valid partner."});
  const partner=await mongoose.model("User").findOne({_id:partnerId,isActive:true,$or:[{role:"PARTNER"},{roles:"PARTNER"}]});
  if(!partner) return res.status(400).json({success:false,message:"Selected partner account is not active."});
  const data=await TransactionRecord.findOneAndUpdate(
    {_id:req.params.id,transactionType:{ $in:["assignment-registration","assignment-closing-opening"] },approvalStatus:"APPROVED",allotmentStatus:"UNASSIGNED"},
    {$set:{assignedPartner:partner._id,allotmentStatus:"ASSIGNED"}},
    {new:true}
  ).populate("assignedPartner","name email");
  if(!data) return res.status(409).json({success:false,message:"Assignment is not approved or is already allotted."});
  res.json({success:true,data});
});

exports.myEmployee = asyncHandler(async(req,res)=>{
  const employee=await employeeForSubmission(req.user);
  if(!employee) return res.status(404).json({success:false,message:"No unique Employee master record matches this account. Ask Admin to set the Employee master name/email to match your login account."});
  res.json({success:true,data:employee});
});
exports.createPlanning = asyncHandler(async(req,res)=>{
  const {startTime,endTime,task,department,workDate} = req.body;

  // The plan always belongs to the logged-in user's own Employee record.
  // Admin may select any active department; employees remain restricted
  // to their assigned department.
  const employee = await employeeForSubmission(req.user);
  if (!employee) {
    const message = "Your login must be linked to an Employee master record before submitting a daily plan.";
    return res.status(400).json({success:false,message});
  }

  let departmentId;
  if (req.user.role === "ADMIN") {
    if (!mongoose.isValidObjectId(department)) {
      return res.status(400).json({success:false,message:"Select an available department for your daily plan."});
    }
    const selectedDepartment = await Department.findOne({_id:department,status:"ACTIVE"});
    if (!selectedDepartment) {
      return res.status(400).json({success:false,message:"Selected department is not available or active."});
    }
    departmentId = selectedDepartment._id;
  } else {
    departmentId = employee.department?._id || employee.department;
    if (department && String(department) !== String(departmentId)) {
      return res.status(403).json({success:false,message:"You can only submit a daily plan for your assigned department."});
    }
  }

  if(!startTime || !endTime || !task || !departmentId) {
    return res.status(400).json({success:false,message:"Start time, end time, task and department are required."});
  }
  if(startTime >= endTime) return res.status(400).json({success:false,message:"End time must be later than start time."});
  const day = new Date(workDate || new Date().toISOString().slice(0,10));
  if (Number.isNaN(day.getTime())) return res.status(400).json({success:false,message:"Select a valid work date."});
  day.setUTCHours(0,0,0,0);
  try {
    const data = await DailyPlanning.create({employee:employee._id,workDate:day,startTime,endTime,task,department:departmentId,createdBy:req.user._id});
    res.status(201).json({success:true,data});
  } catch(e) {
    if(e.code===11000) return res.status(409).json({success:false,message:"A daily planning sheet has already been submitted for this employee and date."});
    throw e;
  }
});
exports.listPlanning = asyncHandler(async(req,res)=>{
  const query={};
  if(req.query.date){const day=new Date(req.query.date);day.setUTCHours(0,0,0,0);const next=new Date(day);next.setUTCDate(next.getUTCDate()+1);query.workDate={$gte:day,$lt:next};}
  if(req.user.role!=="ADMIN"){
    const employee=await currentEmployee(req.user);
    if(!employee) return res.status(400).json({success:false,message:"No unique Employee master record matches this login. Ask Admin to align your Employee master name or email with your login account."});
    query.employee=employee._id;
  } else if(req.query.employeeId) query.employee=req.query.employeeId;
  if(req.query.department) query.department=req.query.department;
  const data=await DailyPlanning.find(query).populate("employee","name employeeCode").populate("department","name").sort({workDate:-1,startTime:1});
  res.json({success:true,data});
});
exports.presentCount = asyncHandler(async(req,res)=>{
  if(req.user.role!=="ADMIN") return deny(res);
  const day=req.query.date?new Date(req.query.date):new Date();day.setHours(0,0,0,0);const next=new Date(day);next.setDate(next.getDate()+1);
  const count=await DailyPlanning.distinct("employee",{workDate:{$gte:day,$lt:next}});
  res.json({success:true,date:day.toISOString().slice(0,10),presentCount:count.length});
});

exports.createLeave = asyncHandler(async(req,res)=>{
  const employee=await employeeForSubmission(req.user);
  if (employee && !employee.designation?.name && employee.designation) {
    await employee.populate("designation", "name");
  }
  if(!employee) return res.status(400).json({success:false,message:"Your login must be linked to an Employee master record before submitting leave."});

  const {leaveType,earlyGoingTime,leaveFrom,leaveTo,contactNo,reason}=req.body;
  if(!["FULL_DAY","HALF_DAY","EARLY_GOING"].includes(leaveType)) return res.status(400).json({success:false,message:"Select a valid leave type."});
  if(leaveType==="EARLY_GOING"&&!earlyGoingTime) return res.status(400).json({success:false,message:"Early going time is required."});
  if(!leaveFrom||!leaveTo||!contactNo||!reason) return res.status(400).json({success:false,message:"Complete all required leave details."});
  if(new Date(leaveTo)<new Date(leaveFrom)) return res.status(400).json({success:false,message:"Leave-to date cannot be earlier than leave-from date."});

  // Snapshot every active Admin and Partner except the applicant. This keeps
  // the approval roster stable even if accounts change after submission.
  const User = mongoose.model("User");
  const reviewers = await User.find({
    isActive: true,
    _id: { $ne: req.user._id },
    $or: [
      { role: { $in: ["ADMIN", "PARTNER"] } },
      { permissions: { $elemMatch: { module: "leave-approval", actions: "update" } } }
    ]
  }).select("_id name role email employeeId permissions").sort({ role: 1, name: 1 });

  const reviewerApprovals = await Promise.all(reviewers.map(async (reviewer) => {
    let reviewerEmployee = reviewer.employeeId
      ? await Employee.findById(reviewer.employeeId).populate("designation", "name")
      : null;
    if (!reviewerEmployee && reviewer.email) {
      reviewerEmployee = await Employee.findOne({
        email: String(reviewer.email).trim().toLowerCase()
      }).populate("designation", "name");
    }
    return {
      userId: reviewer._id,
      name: reviewer.name,
      role: reviewer.role,
      designation: reviewerEmployee?.designation?.name || (reviewer.role === "ADMIN" ? "Administrator" : reviewer.role === "PARTNER" ? "Partner" : "HR / Leave Approver"),
      status: "PENDING"
    };
  }));

  const seq=await Sequence.findOneAndUpdate(
    {_id:"leave-application"},
    {$inc:{value:1}},
    {new:true,upsert:true,setDefaultsOnInsert:true}
  );

  const data=await LeaveApplication.create({
    applicationNo:seq.value,
    employee:employee._id,
    designation:employee.designation?._id||employee.designation,
    submittedBy:req.user._id,
    reviewerApprovals,
    leaveType,
    earlyGoingTime:leaveType==="EARLY_GOING"?earlyGoingTime:"",
    leaveFrom,
    leaveTo,
    contactNo,
    reason,
    applicationDate:new Date()
  });

  res.status(201).json({success:true,data});
});

exports.listLeaves = asyncHandler(async(req,res)=>{
  const query={};

  if(req.user.role==="EMPLOYEE" && !isReviewer(req.user)){
    const employee=await currentEmployee(req.user);
    if(!employee) return res.status(400).json({success:false,message:"No unique Employee master record matches this login. Ask Admin to align your Employee master name or email with your login account."});
    query.employee=employee._id;
  } else if (isReviewer(req.user)) {
    if (req.query.view === "mine") {
      query.submittedBy = req.user._id;
    } else {
      // A reviewer must never see their own application in their approval queue.
      // Keep legacy records without submittedBy visible for backward compatibility.
      query.$or = [
        { submittedBy: { $ne: req.user._id } },
        { submittedBy: { $exists: false } }
      ];
    }
  }

  const data=await LeaveApplication.find(query)
    .populate("employee","name employeeCode")
    .populate("designation","name")
    .sort({applicationNo:-1});

  // Keep already-submitted pending requests approvable when an HR account is
  // granted Leave Approval access after the request was originally submitted.
  if (isReviewer(req.user) && req.query.view !== "mine") {
    const User = mongoose.model("User");
    const activeReviewers = await User.find({
      isActive: true,
      $or: [
        { role: { $in: ["ADMIN", "PARTNER"] } },
        { permissions: { $elemMatch: { module: "leave-approval", actions: "update" } } }
      ]
    }).select("_id name role email employeeId");
    for (const leave of data) {
      if (!Array.isArray(leave.reviewerApprovals)) leave.reviewerApprovals = [];
      let changed = false;
      for (const reviewer of activeReviewers) {
        if (leave.reviewerApprovals.some((item) => String(item.userId) === String(reviewer._id))) continue;
        let reviewerEmployee = reviewer.employeeId ? await Employee.findById(reviewer.employeeId).populate("designation", "name") : null;
        if (!reviewerEmployee && reviewer.email) reviewerEmployee = await Employee.findOne({ email: String(reviewer.email).trim().toLowerCase() }).populate("designation", "name");
        leave.reviewerApprovals.push({
          userId: reviewer._id,
          name: reviewer.name,
          role: reviewer.role,
          designation: reviewerEmployee?.designation?.name || (reviewer.role === "ADMIN" ? "Administrator" : reviewer.role === "PARTNER" ? "Partner" : "HR / Leave Approver"),
          status: reviewer.role === "ADMIN" && ["APPROVED", "REJECTED"].includes(leave.adminStatus)
            ? leave.adminStatus
            : reviewer.role === "PARTNER" && ["APPROVED", "REJECTED"].includes(leave.partnerStatus)
              ? leave.partnerStatus
              : "PENDING"
        });
        changed = true;
      }
      if (changed) await leave.save();
    }
  }
  res.json({success:true,data});
});

exports.reviewLeave = asyncHandler(async(req,res)=>{
  if(!isReviewer(req.user)) return deny(res);
  const {decision,remarks=""}=req.body;
  if(!["APPROVED","REJECTED"].includes(decision)) return res.status(400).json({success:false,message:"Choose approve or reject."});

  const leave=await LeaveApplication.findById(req.params.id);
  if(!leave) return res.status(404).json({success:false,message:"Leave application not found."});
  if(leave.submittedBy && String(leave.submittedBy) === String(req.user._id)) {
    return res.status(403).json({success:false,message:"You cannot approve or reject your own leave application."});
  }

  // New applications use one independent approval item per reviewer.
  const ownApproval = (leave.reviewerApprovals || []).find(
    (item) => String(item.userId) === String(req.user._id)
  );

  if (ownApproval) {
    if (ownApproval.status !== "PENDING") {
      return res.status(409).json({success:false,message:"You have already reviewed this leave application."});
    }
    ownApproval.status = decision;
    ownApproval.remarks = remarks;
    ownApproval.reviewedAt = new Date();
  } else if ((leave.reviewerApprovals || []).length) {
    return res.status(403).json({success:false,message:"You are not included in this application's approval list."});
  } else {
    // Backward compatibility for leave applications submitted before the
    // individual reviewer list was introduced.
    if(req.user.role==="PARTNER"){
      if(leave.partnerStatus!=="PENDING") return res.status(409).json({success:false,message:"Partner review has already been completed."});
      leave.partnerStatus=decision;
      leave.partnerRemarks=remarks;
      leave.partnerReviewedBy=req.user._id;
      leave.partnerReviewedAt=new Date();
    } else {
      if(leave.partnerStatus!=="APPROVED") return res.status(409).json({success:false,message:"Partner approval is required before admin review."});
      if(leave.adminStatus!=="PENDING") return res.status(409).json({success:false,message:"Admin review has already been completed."});
      leave.adminStatus=decision;
      leave.adminRemarks=remarks;
      leave.adminReviewedBy=req.user._id;
      leave.adminReviewedAt=new Date();
    }
  }

  await leave.save();
  res.json({success:true,data:leave});
});

const isSystemAdmin = user => user?.role === "ADMIN";
const canApproveTimeSheet = (user) => user?.role === "PARTNER" ||
  Boolean((user?.permissions || []).find(p => p.module === "daily-overtime-approval" && p.actions?.includes("update")));
const timeMinutes = (value) => { const [h,m] = String(value || "0:0").split(":").map(Number); return h*60+m; };
const timeSheetPopulate = (query) => query.populate("employee", "name employeeCode").populate("entries.assignment", "referenceNo title assignmentNumber assignmentYear assessmentYear financialYear").populate("entries.client", "name").populate("reviewedBy", "name");
exports.dailyTimeSheetOptions = asyncHandler(async(req,res)=>{
  const employee=await currentEmployee(req.user);
  const assignmentQuery={transactionType:{ $in:["assignment-registration","assignment-closing-opening"] },approvalStatus:"APPROVED",allotmentStatus:"ASSIGNED"};
  if(!["ADMIN","PARTNER"].includes(req.user.role)){
    assignmentQuery.$or=[...(employee?._id?[{employee:employee._id}]:[]),{assignedPartner:req.user._id}];
  } else if(req.user.role==="PARTNER") {
    assignmentQuery.assignedPartner=req.user._id;
  }
  const [clients,assignments,employees]=await Promise.all([
    Client.find({status:"ACTIVE"}).select("name").sort({name:1}),
    TransactionRecord.find(assignmentQuery).populate("client","name").select("referenceNo title assignmentNumber assignmentYear assessmentYear financialYear client").sort({createdAt:-1}).limit(500),
    req.user.role === "ADMIN" ? Employee.find({status:"ACTIVE"}).select("name employeeCode").sort({name:1}) : Promise.resolve([])
  ]);
  res.json({success:true,data:{clients,assignments,employees}});
});

exports.createPreviousTimeSheetRequest = asyncHandler(async(req,res)=>{
  if (req.user.role === "ADMIN") return res.status(400).json({success:false,message:"System Admin can enter a previous day's sheet directly."});
  const employee = await employeeForSubmission(req.user);
  if (!employee) return res.status(400).json({success:false,message:"Your login must be linked to an Employee master record."});
  const { workDate, reason } = req.body;
  if (!workDate || !String(reason||"").trim()) return res.status(400).json({success:false,message:"Select the previous work date and provide a reason."});
  const day = new Date(`${workDate}T00:00:00.000Z`);
  const today = new Date(); today.setUTCHours(0,0,0,0);
  if (Number.isNaN(day.getTime()) || day >= today) return res.status(400).json({success:false,message:"A request is only required for a previous date."});
  const existingSheet = await DailyTimeSheet.findOne({employee:employee._id,workDate:day});
  if (existingSheet) return res.status(409).json({success:false,message:"A time sheet already exists for this date."});
  const existing = await PreviousTimeSheetRequest.findOne({employee:employee._id,workDate:day,status:"PENDING"});
  if (existing) return res.status(409).json({success:false,message:"A request for this date is already awaiting System Admin approval."});
  const request = await PreviousTimeSheetRequest.create({employee:employee._id,requestedBy:req.user._id,workDate:day,reason:String(reason).trim()});
  await request.populate("employee","name employeeCode");
  res.status(201).json({success:true,data:request,message:"Previous-day entry request sent to System Admin."});
});

exports.listPreviousTimeSheetRequests = asyncHandler(async(req,res)=>{
  const query = {};
  if (!isSystemAdmin(req.user)) {
    const employee = await employeeForSubmission(req.user);
    if (!employee) return res.status(400).json({success:false,message:"Your login must be linked to an Employee master record."});
    query.employee = employee._id;
  }
  if (req.query.status && req.query.status !== "ALL") query.status = req.query.status;
  const data = await PreviousTimeSheetRequest.find(query)
    .populate("employee","name employeeCode")
    .populate("requestedBy","name email")
    .populate("reviewedBy","name email")
    .sort({createdAt:-1}).limit(500);
  res.json({success:true,data});
});

exports.reviewPreviousTimeSheetRequest = asyncHandler(async(req,res)=>{
  if (!isSystemAdmin(req.user)) return deny(res);
  const { decision, remarks = "" } = req.body;
  if (!["APPROVED","REJECTED"].includes(decision)) return res.status(400).json({success:false,message:"Choose approve or reject."});
  const request = await PreviousTimeSheetRequest.findOne({_id:req.params.id,status:"PENDING"});
  if (!request) return res.status(404).json({success:false,message:"Pending previous-day request not found."});
  request.status = decision;
  request.reviewRemarks = String(remarks||"").trim();
  request.reviewedBy = req.user._id;
  request.reviewedAt = new Date();
  await request.save();
  await request.populate([{path:"employee",select:"name employeeCode"},{path:"requestedBy",select:"name email"},{path:"reviewedBy",select:"name email"}]);
  res.json({success:true,data:request});
});

exports.createDailyTimeSheet = asyncHandler(async(req,res)=>{
  let employee;
  if (req.user.role === "ADMIN" && req.body.employeeId) {
    if (!mongoose.isValidObjectId(req.body.employeeId)) return res.status(400).json({success:false,message:"Select a valid employee."});
    employee = await Employee.findOne({_id:req.body.employeeId,status:"ACTIVE"});
    if (!employee) return res.status(400).json({success:false,message:"Selected employee is not active."});
  } else employee = await employeeForSubmission(req.user);
  if (!employee) return res.status(400).json({success:false,message:"Your login must be linked to an Employee master record before submitting a time sheet."});
  const { workDate, entries = [] } = req.body;
  if (!workDate || !Array.isArray(entries) || !entries.length) return res.status(400).json({success:false,message:"Work date and at least one work entry are required."});
  let total=0, billable=0, nonBillable=0;
  const normalized=[];
  for (const entry of entries) {
    const from=timeMinutes(entry.fromTime), to=timeMinutes(entry.toTime);
    if (!entry.fromTime || !entry.toTime || to<=from || !String(entry.workDetails||"").trim()) return res.status(400).json({success:false,message:"Every row needs valid From/To times and work details. End time must be later than start time."});
    if (!["BILLABLE","NON_BILLABLE"].includes(entry.billingType)) return res.status(400).json({success:false,message:"Choose Billable or Non-Billable for every work row."});
    const hours=Number(((to-from)/60).toFixed(2)); total+=hours;
    if(entry.billingType==="BILLABLE") billable+=hours; else nonBillable+=hours;
    normalized.push({fromTime:entry.fromTime,toTime:entry.toTime,workDetails:String(entry.workDetails).trim(),assignment:mongoose.isValidObjectId(entry.assignment)?entry.assignment:null,assignmentTitle:String(entry.assignmentTitle||""),client:mongoose.isValidObjectId(entry.client)?entry.client:null,clientName:String(entry.clientName||""),billingType:entry.billingType,hours});
  }
  const day=new Date(workDate); if(Number.isNaN(day.getTime())) return res.status(400).json({success:false,message:"Select a valid work date."}); day.setUTCHours(0,0,0,0);
  const todayUtc = new Date(); todayUtc.setUTCHours(0,0,0,0);
  let approvedPreviousRequest = null;
  if (day > todayUtc) return res.status(400).json({success:false,message:"Future-dated time sheets are not allowed."});
  if (day < todayUtc && req.user.role !== "ADMIN") {
    approvedPreviousRequest = await PreviousTimeSheetRequest.findOne({employee:employee._id,workDate:day,status:{ $in:["APPROVED","USED"] }});
    if (!approvedPreviousRequest) return res.status(403).json({success:false,code:"PREVIOUS_DAY_APPROVAL_REQUIRED",message:"Previous-day time entry is locked. Request System Admin approval first."});
  }
  const firstStart=Math.min(...normalized.map(e=>timeMinutes(e.fromTime)));
  const lateComingHours=Number((Math.max(0,firstStart-540)/60).toFixed(2));
  const earlyComingHours=Number((Math.max(0,540-firstStart)/60).toFixed(2));
  const extraWorkingHours=Number((Math.max(0,total-8)).toFixed(2));
  try {
    let data=await DailyTimeSheet.findOne({employee:employee._id,workDate:day});
    if(data){
      if(data.status!=="PENDING") return res.status(409).json({success:false,message:"This day's time sheet has already been reviewed and cannot be changed. Add new tasks on the next working day."});
      data.entries.push(...normalized);
      data.totalHours=Number((data.totalHours+total).toFixed(2));
      data.billableHours=Number((data.billableHours+billable).toFixed(2));
      data.nonBillableHours=Number((data.nonBillableHours+nonBillable).toFixed(2));
      const allStarts=data.entries.map(e=>timeMinutes(e.fromTime));
      const first=Math.min(...allStarts);
      data.lateComingHours=Number((Math.max(0,first-540)/60).toFixed(2));
      data.earlyComingHours=Number((Math.max(0,540-first)/60).toFixed(2));
      data.extraWorkingHours=Number((Math.max(0,data.totalHours-8)).toFixed(2));
      await data.save();
    } else {
      data=await DailyTimeSheet.create({employee:employee._id,workDate:day,entries:normalized,totalHours:Number(total.toFixed(2)),billableHours:Number(billable.toFixed(2)),nonBillableHours:Number(nonBillable.toFixed(2)),lateComingHours,earlyComingHours,extraWorkingHours,status:"APPROVED",createdBy:req.user._id});
    }
    res.status(201).json({success:true,data});
  } catch(e) { if(e.code===11000) return res.status(409).json({success:false,message:"A daily time sheet has already been submitted for this employee and date."}); throw e; }
});

exports.updateDailyTimeSheet = asyncHandler(async(req,res)=>{
  const sheet=await DailyTimeSheet.findOne({_id:req.params.id,status:"PENDING"});
  if(!sheet) return res.status(404).json({success:false,message:"Pending daily time sheet not found."});
  if(String(sheet.createdBy)!==String(req.user._id) && req.user.role!=="ADMIN") return res.status(403).json({success:false,message:"You can only edit your own pending time sheet."});
  const todayKey=new Date(); todayKey.setUTCHours(0,0,0,0);
  const sheetDay=new Date(sheet.workDate); sheetDay.setUTCHours(0,0,0,0);
  if(sheetDay>todayKey) return res.status(400).json({success:false,message:"Future-dated time sheets cannot be edited."});
  if(sheetDay<todayKey && req.user.role!=="ADMIN") {
    const approvedRequest=await PreviousTimeSheetRequest.findOne({employee:sheet.employee,workDate:sheetDay,status:{ $in:["APPROVED","USED"] }});
    if(!approvedRequest) return res.status(403).json({success:false,code:"PREVIOUS_DAY_APPROVAL_REQUIRED",message:"Editing or adding entries to a previous day's time sheet requires System Admin approval first."});
  }
  const entries=Array.isArray(req.body.entries)?req.body.entries:[];
  if(!entries.length) return res.status(400).json({success:false,message:"Add at least one work task."});
  let total=0,billable=0,nonBillable=0;
  const normalized=[];
  for(const entry of entries){
    const from=timeMinutes(entry.fromTime),to=timeMinutes(entry.toTime);
    if(!entry.fromTime||!entry.toTime||to<=from||!String(entry.workDetails||"").trim()) return res.status(400).json({success:false,message:"Every task needs valid From/To times and work details. End time must be later than start time."});
    if(!["BILLABLE","NON_BILLABLE"].includes(entry.billingType)) return res.status(400).json({success:false,message:"Choose Billable or Non-billable for every task."});
    const duration=Number(((to-from)/60).toFixed(2));total+=duration;
    if(entry.billingType==="BILLABLE") billable+=duration; else nonBillable+=duration;
    normalized.push({fromTime:entry.fromTime,toTime:entry.toTime,workDetails:String(entry.workDetails).trim(),assignment:mongoose.isValidObjectId(entry.assignment)?entry.assignment:null,assignmentTitle:String(entry.assignmentTitle||""),client:mongoose.isValidObjectId(entry.client)?entry.client:null,clientName:String(entry.clientName||""),billingType:entry.billingType,hours:duration});
  }
  const first=Math.min(...normalized.map(e=>timeMinutes(e.fromTime)));
  sheet.entries=normalized;
  sheet.totalHours=Number(total.toFixed(2));
  sheet.billableHours=Number(billable.toFixed(2));
  sheet.nonBillableHours=Number(nonBillable.toFixed(2));
  sheet.lateComingHours=Number((Math.max(0,first-540)/60).toFixed(2));
  sheet.earlyComingHours=Number((Math.max(0,540-first)/60).toFixed(2));
  sheet.extraWorkingHours=Number((Math.max(0,total-8)).toFixed(2));
  sheet.status="APPROVED";
  sheet.approvalRemarks="";
  sheet.reviewedBy=null;
  sheet.reviewedAt=null;
  sheet.approvedEarlyWorkHours=0;
  sheet.approvedExtraHours=0;
  await sheet.save();
  await sheet.populate([{path:"employee",select:"name employeeCode"},{path:"entries.assignment",select:"referenceNo title assignmentNumber assignmentYear assessmentYear financialYear"},{path:"entries.client",select:"name"}]);
  res.json({success:true,data:sheet,message:"Today's time sheet has been updated."});
});
exports.listDailyTimeSheets = asyncHandler(async(req,res)=>{
  const query={};
  if(req.query.date){const d=new Date(req.query.date);d.setUTCHours(0,0,0,0);const n=new Date(d);n.setUTCDate(n.getUTCDate()+1);query.workDate={$gte:d,$lt:n};}
  if(req.query.view==="approvals") { if(!canApproveTimeSheet(req.user)) return deny(res); if(req.query.status && req.query.status!=="ALL") query.status=req.query.status; }
  else if(req.user.role !== "ADMIN") { const employee=await currentEmployee(req.user); if(!employee) return res.status(400).json({success:false,message:"No linked Employee master record was found for this account."}); query.employee=employee._id; }
  const data=await timeSheetPopulate(DailyTimeSheet.find(query).sort({workDate:-1,createdAt:-1}));
  res.json({success:true,data});
});
exports.reviewDailyTimeSheet = asyncHandler(async(req,res)=>{
  if(!canApproveTimeSheet(req.user)) return deny(res);
  const {decision,remarks="",approvedEarlyWorkHours=0,approvedExtraHours=0}=req.body;
  if(!["APPROVED","REJECTED"].includes(decision)) return res.status(400).json({success:false,message:"Choose approve or reject."});
  const sheet=await DailyTimeSheet.findOne({_id:req.params.id,status:"PENDING"});
  if(!sheet) return res.status(404).json({success:false,message:"Pending daily time sheet not found."});
  if(String(sheet.createdBy)===String(req.user._id)) return res.status(403).json({success:false,message:"You cannot approve your own time sheet."});
  const early=Number(approvedEarlyWorkHours), extra=Number(approvedExtraHours);
  if(!Number.isFinite(early)||!Number.isFinite(extra)||early<0||extra<0||early>sheet.earlyComingHours||extra>sheet.extraWorkingHours) return res.status(400).json({success:false,message:"Approved hours must be between zero and the submitted hours."});
  sheet.status=decision; sheet.approvalRemarks=String(remarks); sheet.reviewedBy=req.user._id; sheet.reviewedAt=new Date(); sheet.approvedEarlyWorkHours=decision==="APPROVED"?early:0; sheet.approvedExtraHours=decision==="APPROVED"?extra:0;
  await sheet.save(); await sheet.populate([{path:"employee",select:"name employeeCode"},{path:"reviewedBy",select:"name"}]);
  res.json({success:true,data:sheet});
});

exports.createOvertime = asyncHandler(async(req,res)=>{
  const employee=await employeeForSubmission(req.user);
  if(!employee) return res.status(400).json({success:false,message:"Select an employee or ensure your login email matches the Employee master."});
  const {workDate,fromTime,toTime,reason}=req.body;
  if(!workDate||!fromTime||!toTime||!reason) return res.status(400).json({success:false,message:"Date, from time, to time and reason are required."});
  if(fromTime>=toTime) return res.status(400).json({success:false,message:"Overtime end time must be later than start time."});
  const day=new Date(workDate);day.setUTCHours(0,0,0,0);
  const data=await OvertimeRequest.create({employee:employee._id,workDate:day,fromTime,toTime,reason,createdBy:req.user._id});
  res.status(201).json({success:true,data});
});
exports.listOvertime = asyncHandler(async(req,res)=>{
  const query={};
  const overtimeReviewer = ["ADMIN","PARTNER"].includes(req.user.role) ||
    Boolean((req.user.permissions||[]).some(p => p.module === "daily-overtime-approval" && p.actions?.includes("update"))) ||
    Boolean((req.user.permissions||[]).some(p => p.module === "leave-approval" && p.actions?.includes("update")));
  if(!overtimeReviewer){
    const employee=await currentEmployee(req.user);
    if(!employee) return res.status(400).json({success:false,message:"No linked Employee master record was found for this account."});
    query.employee=employee._id;
  }
  if(req.query.status==="PENDING") query.status="PENDING";
  if(req.query.employeeId) query.employee=req.query.employeeId;
  if(req.query.date){const day=new Date(req.query.date);day.setUTCHours(0,0,0,0);const next=new Date(day);next.setUTCDate(next.getUTCDate()+1);query.workDate={$gte:day,$lt:next};}
  const data=await OvertimeRequest.find(query).populate("employee","name employeeCode").sort({workDate:-1,createdAt:-1});
  res.json({success:true,data});
});
exports.reviewOvertime = asyncHandler(async(req,res)=>{
  const overtimeReviewer = ["ADMIN","PARTNER"].includes(req.user.role) ||
    Boolean((req.user.permissions||[]).some(p => p.module === "daily-overtime-approval" && p.actions?.includes("update"))) ||
    Boolean((req.user.permissions||[]).some(p => p.module === "leave-approval" && p.actions?.includes("update")));
  if(!overtimeReviewer) return deny(res);
  const {decision,remarks=""}=req.body;
  if(!["APPROVED","REJECTED"].includes(decision)) return res.status(400).json({success:false,message:"Choose approve or reject."});
  const data=await OvertimeRequest.findOneAndUpdate({_id:req.params.id,status:"PENDING"},{$set:{status:decision,remarks,reviewedBy:req.user._id,reviewedAt:new Date()}},{new:true})
    .populate("employee","name employeeCode");
  if(!data) return res.status(404).json({success:false,message:"Pending overtime request not found."});
  res.json({success:true,data});
});

const TransactionRecord = require("../models/TransactionRecord");
const DailyTimeSheet = require("../models/DailyTimeSheet");
const LeaveApplication = require("../models/LeaveApplication");
const OvertimeRequest = require("../models/OvertimeRequest");
const Employee = require("../../master/models/employeeSchema");
const Client = require("../../master/models/clientSchema");
const asyncHandler = require("../../utils/asyncHandler");
const XLSX = require("xlsx");

const REPORTS = {
  "assignment-register": ["Assignment Register", "assignment-registration"],
  "document-inward-register": ["Document Inward Register", "customer-documents-inward"],
  "assignmentwise-document-list": ["Assignmentwise Document List", "customer-documents-inward"],
  "pending-approval-list": ["Pending Approval List", "assignment-approval"],
  "assignmentwise-allotment-list": ["Assignmentwise Allotment List", "assignment-allotment"],
  "pending-assignments-all": ["Pending Assignments - All", "assignment-registration"],
  "overdue-assignments": ["Overdue Assignments", "assignment-registration"],
  "assignment-completed-not-closed": ["Assignment Completed but Not Closed", "assignment-registration"],
  "closed-assignments": ["List of Closed Assignment", "assignment-registration"],
  "pending-assignments-executive": ["Pending Assignments - Executive", "assignment-registration"],
  "unscheduled-assignments": ["Un Schedule Assignments", "assignment-registration"],
  "assignment-work-history": ["Assignment Work History", "assignment-registration"],
  "daily-timesheet-datewise": ["Daily Time Sheet Register - Datewise", "daily-time-sheet"],
  "daily-timesheet-employeewise": ["Daily Time Sheet Register - Employeewise", "daily-time-sheet"],
  "leave-register-employeewise": ["Leave Register - Employeewise", "leave-application"],
  "overtime-register-employeewise": ["Overtime Register - Employeewise", "daily-overtime-approval"],
  "net-time-spent-summary": ["Net Time Spent - Summary", "daily-time-sheet"],
  "attendance-summary-employeewise": ["Attendance Summary - Employeewise", "daily-time-sheet"],
  "sales-register-clientwise": ["Sales Register - Clientwise", "billing"],
  "sales-register-subassignmentwise": ["Sales Register - Sub-Assignmentwise", "billing"],
  "petty-cash-register": ["Petty Cash Register", "expense-voucher"],
  "petty-cash-register-employeewise": ["Petty Cash Register - Employeewise", "expense-voucher"],
  "expense-summary-report": ["Expense Summary Report", "expense-voucher"],
  "expense-register": ["Expense Register", "expense-voucher"]
};

const dateText = value => value ? new Date(value).toISOString().slice(0, 10) : "";
const money = value => Number(value || 0);
const name = value => value?.name || "";
const reportError = (res, status, message) => res.status(status).json({ success: false, message });

async function employeeForUser(user) {
  if (user.employeeId) return String(user.employeeId);
  if (user.email) {
    const employee = await Employee.findOne({ email: String(user.email).toLowerCase().trim() }).select("_id").lean();
    return employee ? String(employee._id) : null;
  }
  return null;
}

function dateQuery(field, fromDate, toDate) {
  const range = {};
  if (fromDate) range.$gte = new Date(`${fromDate}T00:00:00.000Z`);
  if (toDate) range.$lte = new Date(`${toDate}T23:59:59.999Z`);
  return Object.keys(range).length ? { [field]: range } : {};
}
function baseColumns() {
  return [
    { key: "referenceNo", label: "Reference No." },
    { key: "date", label: "Date", type: "date" },
    { key: "client", label: "Client" },
    { key: "activity", label: "Activity / Details" },
    { key: "status", label: "Status" }
  ];
}
function matchesSearch(rows, search) {
  if (!search) return rows;
  const q = String(search).toLowerCase();
  return rows.filter(row => Object.values(row).some(v => String(v ?? "").toLowerCase().includes(q)));
}
function groupRows(rows, keyFn, labelKey, amountFn) {
  const map = new Map();
  for (const row of rows) {
    const label = keyFn(row) || "Unspecified";
    const current = map.get(label) || { [labelKey]: label, records: 0, amount: 0 };
    current.records += 1;
    current.amount += amountFn(row);
    map.set(label, current);
  }
  return [...map.values()].map(x => ({ ...x, amount: Number(x.amount.toFixed(2)) }));
}
function response(res, title, description, columns, rows, extras = {}) {
  return res.json({ success: true, data: { title, description, columns, rows, totalRecords: rows.length, ...extras } });
}
async function availableFilters(user, reportKey) {
  const canReadEmployees = user.role === "ADMIN" || user.permissions?.some(p => p.module === "employees" && p.actions?.includes("read"));
  const canReadClients = user.role === "ADMIN" || user.permissions?.some(p => p.module === "clients" && p.actions?.includes("read"));
  const [employees, clients] = await Promise.all([
    canReadEmployees ? Employee.find({status:"ACTIVE"}).select("name employeeCode").sort({name:1}).limit(1000).lean() : [],
    canReadClients ? Client.find({status:"ACTIVE"}).select("name").sort({name:1}).limit(1000).lean() : []
  ]);
  return { employees: employees.map(e=>({id:String(e._id),name:e.name,code:e.employeeCode})), clients: clients.map(c=>({id:String(c._id),name:c.name})) };
}

exports.getReport = asyncHandler(async (req, res) => {
  const { reportKey } = req.params;
  const config = REPORTS[reportKey];
  if (!config) return reportError(res, 404, "Report not found.");
  const [title, permissionModule] = config;
  const hasAccess = req.user.role === "ADMIN" ||
    req.user.permissions?.some(p => p.module === permissionModule && p.actions?.includes("read"));
  if (!hasAccess) return reportError(res, 403, `You do not have read access to ${permissionModule}.`);

  const { fromDate = "", toDate = "", employeeId = "", clientId = "", status = "ALL", search = "" } = req.query;
  const isEmployee = req.user.role === "EMPLOYEE";
  const isPartner = req.user.role === "PARTNER";
  const ownEmployeeId = isEmployee ? await employeeForUser(req.user) : null;
  if (isEmployee && !ownEmployeeId) return reportError(res, 403, "Your login is not linked to an Employee master record. Ask Admin to link your employee profile before opening employee reports.");
  const scopeEmployee = isEmployee ? ownEmployeeId : employeeId;
  const rows = [];
  let columns = [];
  let description = "Report data from the MIS transaction records.";

  const transactionReports = [
    "assignment-register","document-inward-register","assignmentwise-document-list","pending-approval-list",
    "assignmentwise-allotment-list","pending-assignments-all","overdue-assignments","assignment-completed-not-closed",
    "closed-assignments","pending-assignments-executive","unscheduled-assignments","assignment-work-history",
    "sales-register-clientwise","sales-register-subassignmentwise","petty-cash-register","petty-cash-register-employeewise",
    "expense-summary-report","expense-register"
  ];

  if (transactionReports.includes(reportKey)) {
    let transactionType = "assignment-registration";
    if (["document-inward-register","assignmentwise-document-list"].includes(reportKey)) transactionType = "customer-documents-inward";
    if (["sales-register-clientwise","sales-register-subassignmentwise"].includes(reportKey)) transactionType = "billing";
    if (["petty-cash-register","petty-cash-register-employeewise","expense-summary-report","expense-register"].includes(reportKey)) transactionType = "expense-voucher";
    const query = {
      transactionType: transactionType === "assignment-registration"
        ? { $in: ["assignment-registration", "assignment-closing-opening"] }
        : transactionType,
      ...dateQuery("transactionDate", fromDate, toDate)
    };
    if (clientId) {
      if (transactionType === "expense-voucher") query["voucherLines.customer"] = clientId;
      else if (["sales-register-clientwise","sales-register-subassignmentwise"].includes(reportKey)) {
        query.$and = [...(query.$and || []), { $or: [{ client: clientId }, { billingEntity: clientId }] }];
      } else query.client = clientId;
    }
    if (scopeEmployee) query.employee = scopeEmployee;
    if (isPartner) {
      query.$and = [...(query.$and || []), { $or: [{ assignedPartner: req.user._id }, { responsiblePartner: req.user._id }] }];
    }
    if (status !== "ALL") {
      if (reportKey === "pending-approval-list") query.approvalStatus = status;
      else query.status = status;
    }
    if (reportKey === "pending-approval-list") query.approvalStatus = "PENDING";
    if (reportKey === "assignmentwise-allotment-list") query.allotmentStatus = "ASSIGNED";
    if (reportKey === "pending-assignments-all" || reportKey === "pending-assignments-executive") query.status = { $nin: ["CLOSED","COMPLETED","CANCELLED"] };
    if (reportKey === "overdue-assignments") { query.scheduledDate = { $lt: new Date() }; query.status = { $nin: ["CLOSED","COMPLETED","CANCELLED"] }; }
    if (reportKey === "assignment-completed-not-closed") { query.completed = true; query.status = { $ne: "CLOSED" }; }
    if (reportKey === "closed-assignments") query.status = "CLOSED";
    if (reportKey === "unscheduled-assignments") { query.scheduledDate = null; query.status = { $nin: ["CLOSED","COMPLETED","CANCELLED"] }; }
    if (reportKey === "petty-cash-register" || reportKey === "petty-cash-register-employeewise") query.paymentMode = "CASH";
    if (reportKey === "petty-cash-register-employeewise") query.payToType = "EMPLOYEE";

    const records = await TransactionRecord.find(query)
      .populate("client","name clientType panNo gstNo address").populate("client.clientType","name").populate("employee","name employeeCode")
      .populate("activityId","name").populate("subActivityId","name").populate("assignmentClass","name")
      .populate("thirdParty","name").populate("createdBy","name").populate("voucherApprovedBy","name").populate("assignedPartner","name")
      .populate("responsiblePartner","name").populate("responsibleManager","name")
      .populate("assignment","referenceNo title").populate("billingEntity","name").populate("voucherLines.accountHead","name")
      .populate("voucherLines.customer","name").populate("assignmentStatusHistory.changedBy","name email").populate("billingCancelledBy","name email").populate("billingAuditHistory.oldEntity","name").populate("billingAuditHistory.newEntity","name").populate("billingAuditHistory.changedBy","name email").sort({ transactionDate: -1, createdAt: -1 }).limit(3000).lean();

    if (reportKey === "assignment-register") {
      columns = [
        {key:"assignmentNo",label:"ASSGN NO."},
        {key:"date",label:"DATE",type:"date"},
        {key:"clientGroup",label:"CLIENT GROUP"},
        {key:"clientName",label:"CLIENT NAME"},
        {key:"assignmentType",label:"ASSIGNMENT TYPE"},
        {key:"assignmentDetails",label:"ASSIGNMENT DETAILS"},
        {key:"financialYear",label:"FIN YEAR"},
        {key:"assessmentYear",label:"ASST YEAR"},
        {key:"scheduledDate",label:"SCHD DATE",type:"date"},
        {key:"partner",label:"PARTNER"},
        {key:"manager",label:"MANAGER"},
        {key:"executive1",label:"EXECUTIVE1"},
        {key:"executive2",label:"EXECUTIVE2"},
        {key:"executive3",label:"EXECUTIVE3"},
        {key:"executive4",label:"EXECUTIVE4"},
        {key:"estimatedHours",label:"ESTMD HRS."},
        {key:"totalHours",label:"TOTAL HRS."},
        {key:"completedOn",label:"COMPLETED ON",type:"date"},
        {key:"billDetails",label:"BILL DETAILS"},
        {key:"billAmount",label:"BILL AMOUNT"},
        {key:"expenseAmount",label:"EXPN AMOUNT"},
        {key:"closedOn",label:"CLOSED ON",type:"date"},
        {key:"completed",label:"COMPLETED"},
        {key:"remarks",label:"REMARK"}
      ];
      const assignmentIds = records.map(record => record._id);
      const timeSheets = assignmentIds.length
        ? await DailyTimeSheet.find({"entries.assignment":{$in:assignmentIds}})
            .select("entries.assignment entries.hours").lean()
        : [];
      const hoursByAssignment = new Map();
      timeSheets.forEach(sheet => (sheet.entries||[]).forEach(entry => {
        if (!entry.assignment) return;
        const id = String(entry.assignment);
        hoursByAssignment.set(id,(hoursByAssignment.get(id)||0)+money(entry.hours));
      }));
      records.forEach(record => {
        const executiveNames = [];
        (record.billingLines||[]).forEach(line => {
          const executive = line.executiveName || line.employee?.name;
          if (executive && !executiveNames.includes(executive)) executiveNames.push(executive);
        });
        (record.completionEntries||[]).forEach(entry => {
          if (entry.name && !executiveNames.includes(entry.name)) executiveNames.push(entry.name);
        });
        const closedHistory = (record.assignmentStatusHistory||[])
          .filter(item => item.status==="CLOSED")
          .sort((a,b)=>new Date(b.changedAt||0)-new Date(a.changedAt||0))[0];
        const billDetails = record.billNumber
          ? `${record.billYear||""}/${String(record.billNumber).padStart(6,"0")}`
          : (record.billYear ? String(record.billYear) : "");
        rows.push({
          assignmentNo:record.referenceNo||"",
          date:dateText(record.transactionDate),
          clientGroup:record.client?.clientType?.name||"",
          clientName:record.client?.name||"",
          assignmentType:record.assignmentClass?.name||record.assignmentType||"",
          assignmentDetails:[record.title,record.description,record.activityId?.name,record.subActivityId?.name,record.subAssignment].filter(Boolean).join(" | "),
          financialYear:record.financialYear||"",
          assessmentYear:record.assessmentYear||"",
          scheduledDate:dateText(record.scheduledDate),
          partner:name(record.responsiblePartner)||name(record.assignedPartner),
          manager:name(record.responsibleManager),
          executive1:executiveNames[0]||"",
          executive2:executiveNames[1]||"",
          executive3:executiveNames[2]||"",
          executive4:executiveNames[3]||"",
          estimatedHours:money(record.estimatedHours),
          totalHours:Number((hoursByAssignment.get(String(record._id))||0).toFixed(2)),
          completedOn:dateText(record.completionDate),
          billDetails,
          billAmount:money(record.netAmount||record.amountReceivable||record.taxableAmount),
          expenseAmount:money(record.outOfPocketExpense),
          closedOn:dateText(closedHistory?.changedAt),
          completed:record.completed?"Yes":"No",
          remarks:record.closingRemarks||record.remarks||""
        });
      });
      description = "Assignment register with client, responsibility, time, completion, billing and closure details. Excel export uses the supplied assignment-register column layout.";
    } else if (reportKey === "sales-register-clientwise") {
      columns = [
        {key:"invoiceNo",label:"INV NO."},{key:"invoiceDate",label:"INV DATE",type:"date"},
        {key:"clientName",label:"CLIENT NAME"},{key:"clientGroup",label:"CLIENT GROUP"},
        {key:"pan",label:"PAN"},{key:"gstNo",label:"GST NO."},{key:"hsnCode",label:"HSN CODE"},
        {key:"address",label:"ADDRESS"},{key:"assignmentNo",label:"ASSIGNEMENT NO."},
        {key:"assignmentName",label:"ASSIGNEMENT NAME"},{key:"financialYear",label:"FIN YEAR"},
        {key:"partner",label:"PARTNER NAME"},{key:"narration",label:"NARRATION"},
        {key:"invoiceAmount",label:"INV.AMOUNT"},{key:"pocketExpense",label:"POKET EXPN"},
        {key:"sgst",label:"SGST"},{key:"cgst",label:"CGST"},{key:"igst",label:"IGST"},
        {key:"netAmount",label:"Net Amount"},{key:"billStatus",label:"BILL STATUS"},
        {key:"entityChangeHistory",label:"ENTITY CHANGE HISTORY"},{key:"cancellationReason",label:"CANCELLATION REASON"},
        {key:"cancelledAt",label:"CANCELLED AT",type:"date"},{key:"cancelledBy",label:"CANCELLED BY"}
      ];
      records.forEach(r => {
        const taxes = r.taxBreakdown || [];
        const taxByName = token => taxes.filter(t => String(t.name||"").toUpperCase().includes(token)).reduce((sum,t)=>sum+money(t.amount),0);
        rows.push({
          invoiceNo:r.referenceNo || (r.billYear && r.billNumber ? `${r.billYear}/${String(r.billNumber).padStart(6,"0")}` : ""),
          invoiceDate:dateText(r.transactionDate),clientName:name(r.billingEntity)||name(r.client),
          clientGroup:r.client?.clientType?.name||"",pan:r.client?.panNo||"",gstNo:r.client?.gstNo||"",
          hsnCode:r.sacCode||"",address:r.client?.address||"",assignmentNo:r.assignment?.referenceNo||"",
          assignmentName:r.assignment?.title||r.title||r.billingActivity||r.billingSubActivity||"",
          financialYear:r.financialYear||"",partner:name(r.responsiblePartner)||name(r.assignedPartner),
          narration:r.description||r.remarks||r.title||"",invoiceAmount:money(r.taxableAmount),
          pocketExpense:money(r.outOfPocketExpense),sgst:taxByName("SGST"),cgst:taxByName("CGST"),
          igst:taxByName("IGST"),netAmount:money(r.netAmount||r.amountReceivable),
          billStatus:r.status||"—",
          entityChangeHistory:(r.billingAuditHistory||[]).filter(h=>h.action==="ENTITY_CHANGED").map(h=>`${h.oldEntity?.name||"—"} → ${h.newEntity?.name||"—"} (${dateText(h.changedAt)})`).join(" | "),
          cancellationReason:r.billingCancellationReason||"",
          cancelledAt:dateText(r.billingCancelledAt),
          cancelledBy:r.billingCancelledBy?.name||""
        });
      });
    } else if (reportKey === "sales-register-subassignmentwise") {
      columns = [
        {key:"invoiceNo",label:"INV NO."},{key:"invoiceDate",label:"INV DATE"},
        {key:"customerName",label:"CUSTOMER NAME"},{key:"customerGroup",label:"CUSTOMER GROUP"},
        {key:"gstNo",label:"GST NO."},{key:"partner",label:"PARTNER NAME"},
        {key:"assignmentNo",label:"ASSIGNEMENT NO."},{key:"assignmentName",label:"ASSIGNEMENT NAME"},
        {key:"financialYear",label:"FIN YEAR"},{key:"feeAmount",label:"FEE AMOUNT"},
        {key:"ope",label:"OPE."},{key:"sgst",label:"SGST"},{key:"cgst",label:"CGST"},
        {key:"igst",label:"IGST"},{key:"netAmount",label:"Net Amount"},
        {key:"billStatus",label:"BILL STATUS"},{key:"entityChangeHistory",label:"ENTITY CHANGE HISTORY"},
        {key:"cancellationReason",label:"CANCELLATION REASON"},{key:"cancelledAt",label:"CANCELLED AT",type:"date"},
        {key:"cancelledBy",label:"CANCELLED BY"}
      ];
      records.forEach(r => {
        const taxes = r.taxBreakdown || [];
        const taxByName = token => taxes.filter(t => String(t.name||"").toUpperCase().includes(token)).reduce((sum,t)=>sum+money(t.amount),0);
        rows.push({
          invoiceNo:r.referenceNo || (r.billYear && r.billNumber ? `${r.billYear}/${String(r.billNumber).padStart(6,"0")}` : ""),
          invoiceDate:dateText(r.transactionDate),customerName:name(r.billingEntity)||name(r.client),
          customerGroup:r.client?.clientType?.name||"",gstNo:r.client?.gstNo||"",
          partner:name(r.responsiblePartner)||name(r.assignedPartner),
          assignmentNo:r.assignment?.referenceNo||r.referenceNo||"",
          assignmentName:r.billingSubActivity||r.billingActivity||r.subAssignment||r.title||"",
          financialYear:r.financialYear||"",feeAmount:money(r.taxableAmount),ope:money(r.outOfPocketExpense),
          sgst:taxByName("SGST"),cgst:taxByName("CGST"),igst:taxByName("IGST"),
          netAmount:money(r.netAmount||r.amountReceivable),billStatus:r.status||"—",
          entityChangeHistory:(r.billingAuditHistory||[]).filter(h=>h.action==="ENTITY_CHANGED").map(h=>`${h.oldEntity?.name||"—"} → ${h.newEntity?.name||"—"} (${dateText(h.changedAt)})`).join(" | "),
          cancellationReason:r.billingCancellationReason||"",cancelledAt:dateText(r.billingCancelledAt),cancelledBy:r.billingCancelledBy?.name||""
        });
      });
    } else if (reportKey === "expense-summary-report") {
      columns = [
        {key:"accountHead",label:"Account Head"},{key:"commonExpenses",label:"Common Expenses"},
        {key:"allocatedToCustomer",label:"Allocated To Customer"},{key:"totalExpense",label:"Total Expn Amount"},
        {key:"cashAmount",label:"Cash Amount"},{key:"chequeAmount",label:"Cheque Amount"}
      ];
      const groups = new Map();
      records.forEach(r => (r.voucherLines||[]).forEach(line => {
        const k=name(line.accountHead)||"Unspecified";
        const g=groups.get(k)||{accountHead:k,commonExpenses:0,allocatedToCustomer:0,totalExpense:0,cashAmount:0,chequeAmount:0};
        const amount=money(line.amount);
        if(line.customer) g.allocatedToCustomer+=amount; else g.commonExpenses+=amount;
        g.totalExpense+=amount;
        if(r.paymentMode==="CHEQUE") g.chequeAmount+=amount; else g.cashAmount+=amount;
        groups.set(k,g);
      }));
      groups.forEach(g=>rows.push(Object.fromEntries(Object.entries(g).map(([k,v])=>[k,typeof v==="number"?Number(v.toFixed(2)):v]))));
    }
    if (reportKey === "assignment-work-history") {
      columns = [{key:"referenceNo",label:"Assignment No."},{key:"status",label:"Status"},{key:"narration",label:"Work History / Narration"},{key:"changedBy",label:"Changed By"},{key:"changedAt",label:"Changed At",type:"date"}];
      records.forEach(r => (r.assignmentStatusHistory||[]).forEach(h=>rows.push({referenceNo:r.referenceNo,status:h.status,narration:h.narration,changedBy:h.changedBy?.name||"",changedAt:dateText(h.changedAt)})));
    } else if (["petty-cash-register","petty-cash-register-employeewise","expense-register"].includes(reportKey)) {
      const employeeWise=reportKey==="petty-cash-register-employeewise";
      const pettyCash=reportKey!=="expense-register";
      columns=pettyCash
        ? (employeeWise
          ? [{key:"date",label:"Date",type:"date"},{key:"referenceNo",label:"Doc ref No."},{key:"accountHead",label:"Account"},{key:"narration",label:"Narration"},{key:"details",label:"Details"},{key:"customer",label:"Customer"},{key:"assignment",label:"Assignment"},{key:"debit",label:"Debit Amount"},{key:"credit",label:"Credit Amount"},{key:"closing",label:"Closing Balance"}]
          : [{key:"date",label:"Date",type:"date"},{key:"referenceNo",label:"Doc ref No."},{key:"payee",label:"Pay To"},{key:"narration",label:"Narration"},{key:"details",label:"Details"},{key:"customer",label:"Customer"},{key:"assignment",label:"Assignment"},{key:"debit",label:"Debit Amount"},{key:"credit",label:"Credit Amount"},{key:"closing",label:"Closing Balance"}])
        : [{key:"date",label:"Date",type:"date"},{key:"referenceNo",label:"Doc ref No."},{key:"payee",label:"Pay To"},{key:"accountHead",label:"Account"},{key:"narration",label:"Narration"},{key:"details",label:"Details"},{key:"customer",label:"Customer"},{key:"assignment",label:"Assignment"},{key:"amount",label:"Amount"},{key:"preparedBy",label:"Prepared By"},{key:"approvedBy",label:"Approved By"},{key:"approvedDate",label:"Aprv Date",type:"date"}];
      records.forEach(r=>(r.voucherLines||[]).forEach(line=>rows.push({
        referenceNo:r.referenceNo,date:dateText(r.transactionDate),
        payee:r.payToType==="THIRD_PARTY"?name(r.thirdParty):name(r.employee),
        accountHead:name(line.accountHead),narration:line.narration||r.description||r.remarks||"",
        details:r.title||r.description||"",customer:name(line.customer),assignment:r.assignment?.referenceNo||"",
        amount:money(line.amount),debit:money(line.amount),credit:0,preparedBy:name(r.createdBy),
        approvedBy:name(r.voucherApprovedBy),approvedDate:dateText(r.voucherApprovedAt),status:r.status
      })));
      rows.sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.referenceNo).localeCompare(String(b.referenceNo)));
      if(pettyCash){
        let balance=0;
        rows.forEach(row=>{balance+=money(row.debit)-money(row.credit);row.closing=Number(balance.toFixed(2));});
      }
    } else if (["document-inward-register","assignmentwise-document-list"].includes(reportKey)) {
      columns = [
        {key:"documentNo",label:"Document / Inward No."},{key:"date",label:"Received Date",type:"date"},
        {key:"client",label:"Client"},{key:"assignment",label:"Assignment No."},
        {key:"document",label:"Document Details"},{key:"employee",label:"Received / Assigned To"},
        {key:"status",label:"Status"}
      ];
      records.forEach(r=>rows.push({
        documentNo:r.referenceNo,date:dateText(r.transactionDate),client:name(r.client),
        assignment:r.assignment?.referenceNo||r.assignment?.title||"",
        document:r.title||r.description||r.documentType||"Document inward",
        employee:name(r.employee),status:r.status
      }));
    } else if (!["sales-register-clientwise","sales-register-subassignmentwise","expense-summary-report","assignment-register"].includes(reportKey)) {
      columns = [
        {key:"referenceNo",label:"Assignment No."},{key:"date",label:"Date",type:"date"},
        {key:"client",label:"Client"},{key:"activity",label:"Activity / Sub-Activity"},
        {key:"employee",label:"Employee"},{key:"partner",label:"Partner"},
        {key:"scheduledDate",label:"Scheduled Date",type:"date"},{key:"status",label:"Status"},
        {key:"approvalStatus",label:"Approval"},{key:"allotmentStatus",label:"Allotment"}
      ];
      records.forEach(r=>rows.push({
        referenceNo:r.referenceNo,date:dateText(r.transactionDate),client:name(r.client),
        activity:[r.assignmentType||r.title,r.subAssignment||""].filter(Boolean).join(" / "),
        employee:name(r.employee),partner:name(r.assignedPartner)||name(r.responsiblePartner),
        scheduledDate:dateText(r.scheduledDate),status:r.status,approvalStatus:r.approvalStatus,allotmentStatus:r.allotmentStatus
      }));
    }
    description = reportKey === "assignmentwise-document-list"
      ? "Documents grouped in the report by their linked assignment reference."
      : reportKey === "pending-approval-list" ? "Assignments currently awaiting approval."
      : reportKey === "overdue-assignments" ? "Open assignments whose scheduled date is before today."
      : "Filtered transaction records from the selected report source.";
  } else if (reportKey.startsWith("daily-timesheet") || reportKey === "net-time-spent-summary" || reportKey === "attendance-summary-employeewise") {
    const query = { ...dateQuery("workDate", fromDate, toDate) };
    if (scopeEmployee) query.employee = scopeEmployee;
    if (status !== "ALL") query.status = status;
    if (clientId) query["entries.client"] = clientId;
    const sheetSort = reportKey === "daily-timesheet-employeewise" ? { employee: 1, workDate: -1 } : { workDate: -1 };
    const sheets = await DailyTimeSheet.find(query).populate("employee","name employeeCode").populate("entries.assignment","referenceNo title").populate("entries.client","name").sort(sheetSort).limit(5000).lean();
    if (reportKey === "net-time-spent-summary" || reportKey === "attendance-summary-employeewise") {
      const map = new Map();
      sheets.forEach(s => {
        const k = String(s.employee?._id||s.employee?.name||"Unknown");
        const g = map.get(k)||{employee:s.employee?.name||"Unknown",employeeCode:s.employee?.employeeCode||"",days:0,totalHours:0,billableHours:0,nonBillableHours:0};
        g.days++; g.totalHours += money(s.totalHours); g.billableHours += money(s.billableHours); g.nonBillableHours += money(s.nonBillableHours); map.set(k,g);
      });
      if (reportKey === "attendance-summary-employeewise") {
        columns = [{key:"employee",label:"Employee"},{key:"employeeCode",label:"Employee Code"},{key:"days",label:"Days With Submitted Timesheet"},{key:"totalHours",label:"Recorded Hours"}];
        map.forEach(g=>rows.push({employee:g.employee,employeeCode:g.employeeCode,days:g.days,totalHours:Number(g.totalHours.toFixed(2))}));
        description = "Attendance proxy based on submitted daily timesheets only; this is not a biometric or leave-adjusted attendance register.";
      } else {
        columns = [{key:"employee",label:"Employee"},{key:"employeeCode",label:"Employee Code"},{key:"days",label:"Recorded Days"},{key:"totalHours",label:"Net Time Spent (Hours)"},{key:"billableHours",label:"Billable Hours"},{key:"nonBillableHours",label:"Non-Billable Hours"}];
        map.forEach(g=>rows.push({...g,totalHours:Number(g.totalHours.toFixed(2)),billableHours:Number(g.billableHours.toFixed(2)),nonBillableHours:Number(g.nonBillableHours.toFixed(2))}));
        description = "Time totals calculated from submitted daily timesheets.";
      }
    } else {
      columns = [{key:"date",label:"Work Date",type:"date"},{key:"employee",label:"Employee"},{key:"employeeCode",label:"Employee Code"},{key:"entries",label:"Work Entries"},{key:"totalHours",label:"Total Hours"},{key:"billableHours",label:"Billable Hours"},{key:"nonBillableHours",label:"Non-Billable Hours"},{key:"status",label:"Status"}];
      sheets.forEach(s=>rows.push({date:dateText(s.workDate),employee:name(s.employee),employeeCode:s.employee?.employeeCode||"",entries:(s.entries||[]).map(e=>`${e.assignment?.referenceNo||e.assignmentTitle||e.client?.name||"Work"}: ${e.workDetails}`).join(" | "),totalHours:money(s.totalHours),billableHours:money(s.billableHours),nonBillableHours:money(s.nonBillableHours),status:s.status}));
      description = "Daily timesheet register with work details and billable / non-billable hours.";
    }
  } else if (reportKey === "leave-register-employeewise") {
    const query = { ...dateQuery("leaveFrom",fromDate,toDate) };
    if (scopeEmployee) query.employee=scopeEmployee;
    const records = await LeaveApplication.find(query).populate("employee","name employeeCode").populate("designation","name").sort({employee:1,leaveFrom:-1}).limit(5000).lean();
    columns=[{key:"applicationNo",label:"Application No."},{key:"employee",label:"Employee"},{key:"employeeCode",label:"Employee Code"},{key:"designation",label:"Designation"},{key:"leaveType",label:"Leave Type"},{key:"from",label:"From",type:"date"},{key:"to",label:"To",type:"date"},{key:"status",label:"Status"},{key:"reason",label:"Reason"}];
    records.forEach(r=>rows.push({applicationNo:r.applicationNo,employee:name(r.employee),employeeCode:r.employee?.employeeCode||"",designation:name(r.designation),leaveType:r.leaveType,from:dateText(r.leaveFrom),to:dateText(r.leaveTo),status:(r.reviewerApprovals||[]).some(a=>a.status==="REJECTED")?"REJECTED":(r.reviewerApprovals||[]).length&&(r.reviewerApprovals||[]).every(a=>a.status==="APPROVED")?"APPROVED":r.adminStatus||r.partnerStatus,reason:r.reason}));
    description="Employee-wise leave application register.";
  } else if (reportKey === "overtime-register-employeewise") {
    const query = { ...dateQuery("workDate",fromDate,toDate) };
    if (scopeEmployee) query.employee=scopeEmployee;
    if (status !== "ALL") query.status=status;
    const records = await OvertimeRequest.find(query).populate("employee","name employeeCode").sort({employee:1,workDate:-1}).limit(5000).lean();
    columns=[{key:"employee",label:"Employee"},{key:"employeeCode",label:"Employee Code"},{key:"date",label:"Work Date",type:"date"},{key:"fromTime",label:"From"},{key:"toTime",label:"To"},{key:"reason",label:"Reason"},{key:"status",label:"Status"},{key:"remarks",label:"Review Remarks"}];
    records.forEach(r=>rows.push({employee:name(r.employee),employeeCode:r.employee?.employeeCode||"",date:dateText(r.workDate),fromTime:r.fromTime,toTime:r.toTime,reason:r.reason,status:r.status,remarks:r.remarks}));
    description="Employee-wise overtime request register.";
  }

  let finalRows = matchesSearch(rows, search);
  if (reportKey === "leave-register-employeewise" && status !== "ALL") finalRows = finalRows.filter(r => r.status === status);
  if (reportKey === "sales-register-clientwise") {
    if (status !== "ALL") finalRows = finalRows.filter(r => String(r.billStatus || "").toUpperCase() === String(status).toUpperCase());
    if (fromDate) finalRows = finalRows.filter(r => r.invoiceDate && r.invoiceDate >= fromDate);
    if (toDate) finalRows = finalRows.filter(r => r.invoiceDate && r.invoiceDate <= toDate);
  }
  return response(res,title,description,columns,finalRows,{ filters: await availableFilters(req.user, reportKey) });
});


const REPORT_COMPANY = "B.S. SHAH & CO.";
function reportDateRange(query={}) {
  const today = new Date();
  const to = query.toDate ? new Date(`${query.toDate}T00:00:00`) : today;
  const financialYearStartYear=to.getMonth()<3?to.getFullYear()-1:to.getFullYear();
  const from = query.fromDate ? new Date(`${query.fromDate}T00:00:00`) : new Date(financialYearStartYear,3,1);
  const fmt = value => value.toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"});
  return `${fmt(from)} TO ${fmt(to)}`;
}
function makeReportWorkbook(reportKey, report, query={}) {
  const rows = report.rows || [];
  const range = reportDateRange(query);
  const titleMap = {
    "expense-register":`Expenses Register ${range}`,
    "expense-summary-report":`Expenses Summary for ${range}`,
    "petty-cash-register":`Petty Cash Register ${range}`,
    "petty-cash-register-employeewise":`Expenses Register ${range}`,
    "sales-register-clientwise":`SALES TAX REGISTER FROM ${range}`,
    "sales-register-subassignmentwise":`SALES TAX REGISTER FROM ${range}`
  };
  const title = titleMap[reportKey] || report.title || "MIS Report";
  const ws = {};
  const merges = [];
  const addCell = (r,c,v,style={}) => {
    const address=XLSX.utils.encode_cell({r,c});
    const cell={v:v??"",t:v instanceof Date?"d":typeof v==="number"?"n":"s",s:style};
    if(typeof v==="number") cell.z="#,##0.00;[Red]-#,##0.00";
    if(v instanceof Date) cell.z="dd mmmm yyyy";
    ws[address]=cell;
  };
  // Derive the exported range from the actual report schema so every report
  // column (including audit/cancellation fields) is retained in the workbook.
  const lastCol = Math.max(0, (report.columns || []).length - 1);
  addCell(0,0,REPORT_COMPANY,{font:{bold:true,sz:14},alignment:{horizontal:"left",vertical:"center"}});
  addCell(1,0,title,{font:{bold:true,sz:12},alignment:{horizontal:"left",vertical:"center"}});
  merges.push({s:{r:0,c:0},e:{r:0,c:lastCol}},{s:{r:1,c:0},e:{r:1,c:lastCol}});
  const summary = reportKey==="expense-summary-report";
  const pettyCash = reportKey==="petty-cash-register" || reportKey==="petty-cash-register-employeewise";
  const headers = (report.columns||[]).map(c=>c.label);
  let dataStart=4;
  if(summary){
    const top=["Account Head","Common","Allocated","Total Expn","Cash","Cheque"];
    const bottom=["","Expenses","To Customer","Amount","Amount","Amount"];
    top.forEach((v,i)=>addCell(3,i,v,{font:{bold:true},alignment:{horizontal:"center",vertical:"center",wrapText:true},fill:{fgColor:{rgb:"E9EDF2"}}}));
    bottom.forEach((v,i)=>addCell(4,i,v,{font:{bold:true},alignment:{horizontal:"center",vertical:"center",wrapText:true},fill:{fgColor:{rgb:"E9EDF2"}}}));
    merges.push({s:{r:3,c:0},e:{r:4,c:0}});
    dataStart=5;
  } else if(pettyCash){
    const top=reportKey==="petty-cash-register-employeewise"
      ? ["Date","Doc ref No.","Account","Narration","Details","Customer","Assignment","Debit","Credit","Closing"]
      : ["Date","Doc ref No.","Pay To","Narration","Details","Customer","Assignment","Debit","Credit","Closing"];
    const bottom=["","","","","","","","Amount","Amount","Balance"];
    top.forEach((v,i)=>addCell(3,i,v,{font:{bold:true},alignment:{horizontal:"center",vertical:"center",wrapText:true},fill:{fgColor:{rgb:"E9EDF2"}}}));
    bottom.forEach((v,i)=>addCell(4,i,v,{font:{bold:true},alignment:{horizontal:"center",vertical:"center"},fill:{fgColor:{rgb:"E9EDF2"}}}));
    for(let i=0;i<7;i++) merges.push({s:{r:3,c:i},e:{r:4,c:i}});
    dataStart=5;
  } else {
    headers.forEach((v,i)=>addCell(3,i,v,{font:{bold:true},alignment:{horizontal:"center",vertical:"center",wrapText:true},fill:{fgColor:{rgb:"E9EDF2"}}}));
  }
  rows.forEach((row,ri)=>{
    const excelRow=dataStart+ri;
    if(summary){
      [row.accountHead,row.commonExpenses,row.allocatedToCustomer,row.totalExpense,row.cashAmount,row.chequeAmount]
        .forEach((v,ci)=>addCell(excelRow,ci,v,{alignment:{vertical:"center",horizontal:ci?"right":"left"}}));
    } else {
      (report.columns||[]).forEach((col,ci)=>{
        let value=row[col.key];
        if(value===null||value===undefined) value="";
        if(col.type==="date" && value) value=new Date(`${value}T00:00:00`);
        addCell(excelRow,ci,value,{alignment:{vertical:"center",wrapText:ci===5}});
      });
    }
  });
  if(summary){
    const totalRow=dataStart+rows.length;
    const sum=key=>rows.reduce((acc,row)=>acc+Number(row[key]||0),0);
    ["TOTAL",sum("commonExpenses"),sum("allocatedToCustomer"),sum("totalExpense"),sum("cashAmount"),sum("chequeAmount")]
      .forEach((v,ci)=>addCell(totalRow,ci,typeof v==="number"?Number(v.toFixed(2)):v,{font:{bold:true},alignment:{horizontal:ci?"right":"left"},fill:{fgColor:{rgb:"F1F4F7"}}}));
  }
  const widths = headers.map((h,i)=>({wch:Math.max(12,Math.min(30,String(h).length+5))}));
  if(reportKey==="expense-register") [12,19,20,22,30,26,22,20,15,18,18,15].forEach((w,i)=>widths[i]={wch:w});
  if(reportKey==="petty-cash-register"||reportKey==="petty-cash-register-employeewise") [13,19,22,28,26,22,20,15,15,17].forEach((w,i)=>widths[i]={wch:w});
  if(reportKey==="sales-register-clientwise") [17,14,24,20,16,18,15,28,20,28,14,22,30,16,16,14,14,14,17,14,36,28,16,20].forEach((w,i)=>widths[i]={wch:w});
  if(reportKey==="sales-register-subassignmentwise") [17,14,24,20,18,22,20,28,14,16,14,14,14,14,17,14,36,28,16,20].forEach((w,i)=>widths[i]={wch:w});
  ws["!merges"]=merges;
  ws["!cols"]=widths;
  ws["!rows"]=[{hpt:24},{hpt:22},{hpt:8},{hpt:30},...((summary||pettyCash)?[{hpt:26}]:[])];
  ws["!ref"]=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(dataStart+rows.length,summary?dataStart+rows.length:3),c:lastCol}});
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,"Report");
  return wb;
}
exports.exportReport = asyncHandler(async (req,res,next) => {
  const exportToday=new Date();
  const exportTo=req.query.toDate || exportToday.toISOString().slice(0,10);
  const exportToDate=new Date(`${exportTo}T00:00:00`);
  const financialYearStartYear=exportToDate.getMonth()<3?exportToDate.getFullYear()-1:exportToDate.getFullYear();
  const exportFrom=req.query.fromDate || `${financialYearStartYear}-04-01`;
  req.query.fromDate=exportFrom;
  req.query.toDate=exportTo;
  let payload=null, statusCode=200;
  const capture={
    status(code){statusCode=code;return this;},
    json(data){payload=data;return this;}
  };
  await exports.getReport(req,capture,next);
  if(statusCode!==200||!payload?.success) return res.status(statusCode).json(payload||{success:false,message:"Unable to export report."});
  const workbook=makeReportWorkbook(req.params.reportKey,payload.data,req.query);
  const buffer=XLSX.write(workbook,{type:"buffer",bookType:"xlsx",cellStyles:true});
  const filename=`${req.params.reportKey}-${new Date().toISOString().slice(0,10)}.xlsx`;
  res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition",`attachment; filename="${filename}"`);
  return res.send(buffer);
});

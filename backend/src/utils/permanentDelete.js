const User = require("../models/User");
const Employee = require("../master/models/employeeSchema");
const Client = require("../master/models/clientSchema");
const TransactionRecord = require("../transactions/models/TransactionRecord");
const DailyTimeSheet = require("../transactions/models/DailyTimeSheet");
const DailyPlanning = require("../transactions/models/DailyPlanning");
const LeaveApplication = require("../transactions/models/LeaveApplication");
const OvertimeRequest = require("../transactions/models/OvertimeRequest");

async function permanentlyDeleteEmployee(employeeId, userId = null) {
  const employee = employeeId ? await Employee.findById(employeeId) : null;
  const linkedUsers = await User.find({ $or: [
    ...(employeeId ? [{ employeeId }] : []),
    ...(userId ? [{ _id: userId }] : [])
  ] });
  const userIds = linkedUsers.map(u => u._id);
  if (linkedUsers.some(u => u.role === "ADMIN")) throw new Error("System Admin accounts cannot be permanently deleted here.");

  const employeeIds = employee ? [employee._id] : [];
  if (employeeIds.length) {
    await Promise.all([
      DailyPlanning.deleteMany({ $or: [{ employee: { $in: employeeIds } }, ...(userIds.length ? [{ createdBy: { $in: userIds } }] : [])] }),
      DailyTimeSheet.deleteMany({ $or: [{ employee: { $in: employeeIds } }, ...(userIds.length ? [{ createdBy: { $in: userIds } }] : [])] }),
      OvertimeRequest.deleteMany({ $or: [{ employee: { $in: employeeIds } }, ...(userIds.length ? [{ createdBy: { $in: userIds } }] : [])] }),
      LeaveApplication.deleteMany({ $or: [{ employee: { $in: employeeIds } }, ...(userIds.length ? [{ userId: { $in: userIds } }, { submittedBy: { $in: userIds } }] : [])] }),
      TransactionRecord.deleteMany({ $or: [{ employee: { $in: employeeIds } }, { "billingLines.employee": { $in: employeeIds } }] })
    ]);
    await Employee.deleteMany({ _id: { $in: employeeIds } });
  }
  if (userIds.length) await User.deleteMany({ _id: { $in: userIds } });
  return { employeeDeleted: !!employee, linkedAccountsDeleted: userIds.length };
}

async function permanentlyDeleteClient(clientId) {
  const client = await Client.findById(clientId);
  if (!client) return null;
  const related = await TransactionRecord.find({ $or: [
    { client: client._id }, { billingEntity: client._id }, { "voucherLines.customer": client._id }
  ] }).select("_id transactionType").lean();
  const relatedIds = related.map(x => x._id);
  const assignmentIds = related.filter(x => String(x.transactionType || "").toUpperCase().includes("ASSIGNMENT")).map(x => x._id);
  await DailyTimeSheet.deleteMany({ $or: [ { client: client._id }, ...(assignmentIds.length ? [{ assignment: { $in: assignmentIds } }] : []) ] });
  if (relatedIds.length) await TransactionRecord.deleteMany({ $or: [ { _id: { $in: relatedIds } }, { assignment: { $in: assignmentIds } } ] });
  await Client.findByIdAndDelete(client._id);
  return { clientDeleted: true, linkedTransactionsDeleted: relatedIds.length };
}

module.exports = { permanentlyDeleteEmployee, permanentlyDeleteClient };

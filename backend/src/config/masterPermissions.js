const MASTER_MODULES = [
  { key: "client-types", label: "Client Types", group: "Client Management" },
  { key: "clients", label: "Clients", group: "Client Management" },
  { key: "activities", label: "Activities / Services", group: "Service Management" },
  { key: "sub-activities", label: "Sub Activities", group: "Service Management" },
  { key: "assignment-classes", label: "Assignment Classes", group: "Service Management" },
  { key: "hsn-sac", label: "HSN / SAC Codes", group: "Tax & Compliance" },
  { key: "departments", label: "Departments", group: "Employee Management" },
  { key: "designations", label: "Designations", group: "Employee Management" },
  { key: "employees", label: "Employees", group: "Employee Management" },
  { key: "document-types", label: "Document Types", group: "General Masters" },
  { key: "expense-account-heads", label: "Expense Account Heads", group: "Finance Masters" },
  { key: "suppliers", label: "Suppliers", group: "Finance Masters" },
  { key: "charge-types", label: "Charge Types", group: "Finance Masters" },
  { key: "states", label: "States", group: "General Masters" },
  { key: "currencies", label: "Currencies", group: "General Masters" }
];

const TRANSACTION_MODULES = [
  { key: "assignment-registration", label: "Assignment Registration", group: "Assignments" },
  { key: "assignment-approval", label: "Assignment Approval", group: "Assignments" },
  { key: "assignment-allotment", label: "Assignment Allotment", group: "Assignments" },
  { key: "assignment-completion-reschedule", label: "Assignment Completion / Re-Schedule", group: "Assignments" },
  { key: "customer-documents-inward", label: "Customer's Documents Inward", group: "Operations" },
  { key: "general-work-allotment", label: "General (Non-Professional) Work Allotment", group: "Operations" },
  { key: "daily-time-sheet", label: "Daily Time Sheet", group: "Time & Attendance" },
  { key: "daily-overtime-approval", label: "Overtime Requests & Approval", group: "Time & Attendance" },
  { key: "expense-voucher", label: "Expense Voucher", group: "Finance" },
  { key: "expense-voucher-approval", label: "Expense Voucher Approval", group: "Finance" },
  { key: "billing", label: "Billing", group: "Finance" },
  { key: "assignment-closing-opening", label: "Assignment Closing / Opening", group: "Assignments" },
  { key: "holiday-list", label: "Holiday List", group: "Leave & Holidays" },
  { key: "leave-application", label: "Leave Application", group: "Leave & Holidays" },
  { key: "leave-approval", label: "Leave Approval", group: "Leave & Holidays" }
];

const ACTIONS = ["read", "create", "update", "delete"];
const ALL_MODULES = [...MASTER_MODULES, ...TRANSACTION_MODULES];

module.exports = { MASTER_MODULES, TRANSACTION_MODULES, ALL_MODULES, ACTIONS };

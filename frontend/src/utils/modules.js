export const MODULES = [
  { key: "client-types", label: "Client Group Co.", group: "Client Details" },
  { key: "clients", label: "Client", group: "Client Details" },
  { key: "activities", label: "Activity", group: "Service Setup" },
  { key: "sub-activities", label: "Sub-Activity", group: "Service Setup" },
  { key: "assignment-classes", label: "Assignment Class", group: "Service Setup" },
  { key: "hsn-sac", label: "HSN/SAC", group: "Service Setup" },
  { key: "departments", label: "Department", group: "Employee Setup" },
  { key: "designations", label: "Designation", group: "Employee Setup" },
  { key: "employees", label: "Employee", group: "Employee Setup" },
  { key: "document-types", label: "Document Type", group: "Accounts & Vendors" },
  { key: "expense-account-heads", label: "Expense Account Head", group: "Accounts & Vendors" },
  { key: "suppliers", label: "Supplier", group: "Accounts & Vendors" },
  { key: "charge-types", label: "Charges", group: "Charges & Tax" },
  { key: "states", label: "State", group: "Location & Currency" },
  { key: "currencies", label: "Currency", group: "Location & Currency" }
];

export const TRANSACTION_MODULES = [
  { key: "assignment-registration", label: "Assignment Registration", group: "Assignments" },
  { key: "assignment-approval", label: "Assignment Approval", group: "Assignments" },
  { key: "assignment-allotment", label: "Assignment Allotment", group: "Assignments" },
  { key: "assignment-completion-reschedule", label: "Assignment Completion / Re-Schedule", group: "Assignments" },
  { key: "customer-documents-inward", label: "Customer's Documents Inward", group: "Operations" },
  { key: "general-work-allotment", label: "General (Non-Professional) Work Allotment", group: "Operations" },
  { key: "daily-time-sheet", label: "Daily Planning Sheet", group: "Time & Attendance" },
  { key: "daily-overtime-approval", label: "Overtime Requests & Approval", group: "Time & Attendance" },
  { key: "expense-voucher", label: "Expense Voucher", group: "Finance" },
  { key: "expense-voucher-approval", label: "Expense Voucher Approval", group: "Finance" },
  { key: "billing", label: "Billing", group: "Finance" },
  { key: "assignment-closing-opening", label: "Assignment Closing / Opening", group: "Assignments" },
  { key: "holiday-list", label: "Holiday List", group: "Leave & Holidays" },
  { key: "leave-application", label: "Leave Application", group: "Leave & Holidays" },
  { key: "leave-approval", label: "Leave Approval", group: "Leave & Holidays" }
];

export const ACTIONS = ["read", "create", "update", "delete"];

export function can(user, moduleKey, action = "read") {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  return Boolean(user.permissions?.find((p) => p.module === moduleKey)?.actions.includes(action));
}

export function visibleModules(user) {
  return MODULES.filter((module) => can(user, module.key, "read"));
}

export function visibleTransactions(user) {
  return TRANSACTION_MODULES.filter((module) => can(user, module.key, "read"));
}

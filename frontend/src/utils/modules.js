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
  { key: "currencies", label: "Currency", group: "Location & Currency" },
  { key: "customer-ledger", label: "Customer & Tally A/c Link", group: "Tally Interface" },
  { key: "activity-ledger", label: "Sub-Activity & Tally A/c Link", group: "Tally Interface" },
  { key: "charge-ledger", label: "Charges & Tally A/c Link", group: "Tally Interface" },
  { key: "expense-ledger", label: "Out of Pocket Expenses & Tally A/c Link", group: "Tally Interface" },
  { key: "invoice-posting", label: "Invoice Posting to Tally", group: "Tally Interface" },
  { key: "expense-posting", label: "Expenses Voucher Posting Tally", group: "Tally Interface" },
  { key: "sync-history", label: "Sync & Approval History", group: "Tally Interface" },
  { key: "tally-data", label: "Tally Data & Reports API", group: "Tally Interface" },
  { key: "tally-write", label: "Tally Ledger / Voucher Write API", group: "Tally Interface" }
];

export const TRANSACTION_MODULES = [
  { key: "assignment-registration", label: "Assignment Registration", group: "Assignments" },
  { key: "assignment-approval", label: "Assignment Approval", group: "Assignments" },
  { key: "assignment-allotment", label: "Assignment Allotment", group: "Assignments" },
  { key: "general-work-allotment", label: "General Work Allotment", group: "Assignments" },
  { key: "customer-documents-inward", label: "Customer's Documents Inward", group: "Operations" },
  { key: "daily-time-sheet", label: "Daily Time Sheet", group: "Time & Attendance" },
  { key: "daily-overtime-approval", label: "Daily Overtime Approval", group: "Time & Attendance" },
  { key: "expense-voucher", label: "Expense Voucher", group: "Finance" },
  { key: "expense-voucher-approval", label: "Expense Voucher Approval", group: "Finance" },
  { key: "billing", label: "Billing", group: "Finance" },
  { key: "assignment-closing-opening", label: "Assignment Closing / Opening", group: "Assignments" },
  { key: "holiday-list", label: "Holiday List", group: "Leave & Holidays" },
  { key: "leave-application", label: "Leave Application", group: "Leave & Holidays" },
  { key: "leave-approval", label: "Leave Approval", group: "Leave & Holidays" }
];


export const REPORT_MODULES = [
  { key: "assignment-register", label: "Assignment Register", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "document-inward-register", label: "Document Inward Register", group: "Assignments & Documents", permission: "customer-documents-inward" },
  { key: "assignmentwise-document-list", label: "Assignmentwise Document List", group: "Assignments & Documents", permission: "customer-documents-inward" },
  { key: "pending-approval-list", label: "Pending Approval List", group: "Assignments & Documents", permission: "assignment-approval" },
  { key: "assignmentwise-allotment-list", label: "Assignmentwise Allotment List", group: "Assignments & Documents", permission: "assignment-allotment" },
  { key: "pending-assignments-all", label: "Pending Assignments - All", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "overdue-assignments", label: "Overdue Assignments", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "assignment-completed-not-closed", label: "Assignment Completed but Not Closed", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "closed-assignments", label: "List of Closed Assignment", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "pending-assignments-executive", label: "Pending Assignments - Executive", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "unscheduled-assignments", label: "Un Schedule Assignments", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "assignment-work-history", label: "Assignment Work History", group: "Assignments & Documents", permission: "assignment-registration" },
  { key: "daily-timesheet-datewise", label: "Daily Time Sheet Register - Datewise", group: "Time & Attendance", permission: "daily-time-sheet" },
  { key: "daily-timesheet-employeewise", label: "Daily Time Sheet Register - Employeewise", group: "Time & Attendance", permission: "daily-time-sheet" },
  { key: "leave-register-employeewise", label: "Leave Register - Employeewise", group: "Time & Attendance", permission: "leave-application" },
  { key: "overtime-register-employeewise", label: "Overtime Register - Employeewise", group: "Time & Attendance", permission: "daily-overtime-approval" },
  { key: "net-time-spent-summary", label: "Net Time Spent - Summary", group: "Time & Attendance", permission: "daily-time-sheet" },
  { key: "attendance-summary-employeewise", label: "Attendance Summary - Employeewise", group: "Time & Attendance", permission: "daily-time-sheet" },
  { key: "sales-register-clientwise", label: "Sales Register - Clientwise", group: "Sales", permission: "billing" },
  { key: "sales-register-subassignmentwise", label: "Sales Register - Sub-Assignmentwise", group: "Sales", permission: "billing" },
  { key: "petty-cash-register", label: "Petty Cash Register", group: "Finance", permission: "expense-voucher" },
  { key: "petty-cash-register-employeewise", label: "Petty Cash Register - Employeewise", group: "Finance", permission: "expense-voucher" },
  { key: "expense-summary-report", label: "Expense Summary Report", group: "Finance", permission: "expense-voucher" },
  { key: "expense-register", label: "Expense Register", group: "Finance", permission: "expense-voucher" }
];

export const ACTIONS = ["read", "create", "update", "delete"];

export function can(user, moduleKey, action = "read") {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (moduleKey === "daily-overtime-approval" && user.permissions?.some(p => p.module === "leave-approval" && p.actions?.includes(action))) return true;
  return Boolean(user.permissions?.find((p) => p.module === moduleKey)?.actions.includes(action));
}

export function visibleModules(user) {
  return MODULES.filter((module) => can(user, module.key, "read"));
}

export function visibleTransactions(user) {
  const items = TRANSACTION_MODULES.filter((module) => can(user, module.key, "read"));
  // Client PDF Pack is a billing workflow, not a general transaction module.
  if (can(user, "billing", "read")) { items.push({ key: "client-pdf-pack", label: "Client PDF Pack", group: "Finance" }); items.push({ key: "billing-pdf-generation", label: "Billing PDF Generation", group: "Finance" }); }
  if (can(user, "billing", "read") || can(user, "expense-voucher", "read")) items.push({ key: "excel-to-pdf", label: "Excel to PDF Converter", group: "Finance" });
  if (can(user, "billing", "read") || can(user, "expense-voucher", "read")) items.push({ key: "word-to-pdf", label: "Word to PDF Converter", group: "Finance" });

  return items;
}

export function visibleReports(user) { return REPORT_MODULES.filter(report => can(user, report.permission, "read")); }

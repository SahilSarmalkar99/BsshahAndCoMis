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

const ACTIONS = ["read", "create", "update", "delete"];

module.exports = { MASTER_MODULES, ACTIONS };

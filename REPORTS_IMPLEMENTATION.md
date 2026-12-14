# MIS Reports Module

## What's included
- Permission-aware Reports navigation in the React sidebar.
- 24 report destinations based on the supplied menu image.
- A reusable report page with date range, search, employee/client/status filters, refresh and CSV export (Excel-compatible).
- Authenticated Express endpoint: `GET /api/reports/:reportKey`.
- MongoDB report queries built from the existing `TransactionRecord`, `DailyTimeSheet`, `LeaveApplication`, `OvertimeRequest`, `Employee`, and `Client` collections.

## Report keys
- `assignment-register` — Assignment Register (read permission: `assignment-registration`)\n- `document-inward-register` — Document Inward Register (read permission: `customer-documents-inward`)\n- `assignmentwise-document-list` — Assignmentwise Document List (read permission: `customer-documents-inward`)\n- `pending-approval-list` — Pending Approval List (read permission: `assignment-approval`)\n- `assignmentwise-allotment-list` — Assignmentwise Allotment List (read permission: `assignment-allotment`)\n- `pending-assignments-all` — Pending Assignments - All (read permission: `assignment-registration`)\n- `overdue-assignments` — Overdue Assignments (read permission: `assignment-registration`)\n- `assignment-completed-not-closed` — Assignment Completed but Not Closed (read permission: `assignment-registration`)\n- `closed-assignments` — List of Closed Assignment (read permission: `assignment-registration`)\n- `pending-assignments-executive` — Pending Assignments - Executive (read permission: `assignment-registration`)\n- `unscheduled-assignments` — Un Schedule Assignments (read permission: `assignment-registration`)\n- `assignment-work-history` — Assignment Work History (read permission: `assignment-registration`)\n- `daily-timesheet-datewise` — Daily Time Sheet Register - Datewise (read permission: `daily-time-sheet`)\n- `daily-timesheet-employeewise` — Daily Time Sheet Register - Employeewise (read permission: `daily-time-sheet`)\n- `leave-register-employeewise` — Leave Register - Employeewise (read permission: `leave-application`)\n- `overtime-register-employeewise` — Overtime Register - Employeewise (read permission: `daily-overtime-approval`)\n- `net-time-spent-summary` — Net Time Spent - Summary (read permission: `daily-time-sheet`)\n- `attendance-summary-employeewise` — Attendance Summary - Employeewise (read permission: `daily-time-sheet`)\n- `sales-register-clientwise` — Sales Register - Clientwise (read permission: `billing`)\n- `sales-register-subassignmentwise` — Sales Register - Sub-Assignmentwise (read permission: `billing`)\n- `petty-cash-register` — Petty Cash Register (read permission: `expense-voucher`)\n- `petty-cash-register-employeewise` — Petty Cash Register - Employeewise (read permission: `expense-voucher`)\n- `expense-summary-report` — Expense Summary Report (read permission: `expense-voucher`)\n- `expense-register` — Expense Register (read permission: `expense-voucher`)\n
## Access control
- Admin can access all report pages.
- Other users see a report in navigation only when they have `read` permission for the source module.
- The backend independently checks the same source-module permission.
- Employee accounts are restricted to their linked Employee master record. The backend returns a clear access error if the login has no linked Employee record.
- Partner records are restricted to assignments linked to that Partner account for assignment-style transaction reports.

## Important data notes
- `Attendance Summary - Employeewise` currently derives days and recorded hours from submitted Daily Time Sheets because this project does not contain a separate biometric/punch attendance model. The page explicitly labels this limitation; it must not be treated as an official attendance register.
- `Assignment Work History` reads the existing `assignmentStatusHistory` entries. Only status changes already stored in that history are shown.
- Document reports read records stored under the existing `customer-documents-inward` transaction type and show the linked assignment when it exists.
- Sales reports are derived from saved Billing transactions; expense and petty-cash reports are derived from saved Expense Voucher records.

## API filters
`fromDate`, `toDate`, `employeeId`, `clientId`, `status`, and `search` are accepted as query parameters. The report page applies selected filters when the filter/refresh control is pressed; pressing Enter in search also reloads the report.

## Run
Install dependencies in the existing `backend` and `frontend` folders using the project's existing package manifests, then start the backend and frontend with the existing project scripts.


## Latest report refinements
- Report filters (date range, employee, client, status and search) now auto-refresh after a short 350 ms debounce; the funnel/apply button has been removed. The refresh icon remains for manual reload.
- Assignment Register returns the Excel column order requested by the user: ASSGN NO., DATE, CLIENT GROUP, CLIENT NAME, ASSIGNMENT TYPE, ASSIGNMENT DETAILS, FIN YEAR, ASST YEAR, SCHD DATE, PARTNER, MANAGER, EXECUTIVE1-4, ESTMD HRS., TOTAL HRS., COMPLETED ON, BILL DETAILS, BILL AMOUNT, EXPN AMOUNT, CLOSED ON, COMPLETED, REMARK.
- Assignment Register total hours are summed from daily timesheet entries linked to each assignment. Client group is derived from the client's Client Type. Executive names are taken from recorded billing-line executive names and completion entries. Fields not present in the current data model remain blank/zero rather than being fabricated.
- Export remains Excel-compatible UTF-8 CSV and uses the report's exact column labels and order.

## Report-specific Excel layouts
- Added a server-generated `.xlsx` export route at `GET /reports/:reportKey/export`. It uses the same report filters and access checks as the on-screen report.
- Expense Register: merged company/title rows and the requested 12-column layout, including payee, account, narration, details, customer, assignment, amount, preparer, approver and approval date.
- Expense Summary: two-tier headers for Common Expenses, Allocated To Customer, Total Expense, Cash and Cheque; account-head totals and a grand total row.
- Petty Cash Register and Petty Cash Register - Employeewise: two-tier debit/credit/closing headers and the requested ten-column layouts.
- Sales Register and Sales Register - Sub-Assignmentwise: row-level invoice details with the requested 19-column and 15-column layouts respectively.
- The export date range follows the selected date filters. When no date range is supplied, it defaults to the current financial year start (1 April) through today.
- Current transaction data does not contain an opening petty-cash balance field. The Closing Balance column therefore represents the cumulative movement calculated from zero (debit minus credit), not a verified ledger balance. Link an opening balance source before using it as an accounting closing balance.
- Client PAN, GST number, address and client group are read from the linked Client master. Missing master data is left blank.

## Billing print template
- Billing's Print action now uses the uploaded B. S. Shah & Co. one-page TAX INVOICE template (PDF page 1) instead of the previous generic invoice printout.
- The on-screen billing register and billing-entry UI are unchanged; this layout is applied only to the browser print document.
- Client PAN, GSTIN, address and state are populated from the linked Client master for invoice printing.
- Invoice number/date, payment terms, place of supply, PO details, service narration, out-of-pocket amount, taxable value, GST breakdown, total tax, invoice total, amount in words and firm bank/signatory details are mapped into the supplied layout.
- Firm contact, PAN, GSTIN, MSME, SAC and bank details follow the uploaded sample invoice. Review these fixed firm details if they change.

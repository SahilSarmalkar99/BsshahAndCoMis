# Billing workflow setup

## What is included
- Dedicated Billing transaction screen with recipient/supplier copy, client, site, assignment, date range, currency, SAC, GST, PO, place of supply, narration, TDS and authorised-by fields.
- Billable entries are sourced from approved Daily Time Sheets for the selected assignment and billing period. Non-billable entries are excluded.
- Set the hourly rate for each generated time entry and add fixed-charge lines when needed.
- Approved Expense Vouchers linked to the assignment are aggregated into Out of Pocket Expenses. Each expense voucher must be linked to the assignment in its Expense Voucher form before approval to be included.
- Generates yearly bill references such as `2026BILL/000001`.
- Creates a downloadable CSV detail file that opens in Excel, with service time rows and individual out-of-pocket voucher/account/narration rows.
- Provides a print-friendly bill view.
- On successful bill creation, the related assignment is automatically marked CLOSED and records the closure date, time, user and bill reference in its closing remarks.

## Permissions
Grant the relevant users `Billing` Read and Create permissions. They also need access to the related client and assignment masters to maintain those records. Employees entering expense vouchers need Assignment Registration Read permission if they are expected to link expenses to an assignment.

## Important business rules
- Only approved time sheets and entries marked BILLABLE are included.
- Only approved Expense Vouchers with a related Assignment are included in Out of Pocket Expenses.
- The bill is generated once per assignment lifecycle because bill generation closes the assignment. Re-open the assignment through the existing Assignment Closing / Opening workflow if another bill is required.
- Intra-state GST splits the configured rate equally into CGST and SGST; inter-state GST applies the full rate as IGST. Confirm tax type, SAC, rate, place of supply and TDS with the finance team before issuing an invoice.
- CSV is Excel-compatible and contains detailed rows; this is not an `.xlsx` workbook.

## Validation status
Backend JavaScript syntax and frontend JSX parsing were checked. A live MongoDB integration test, production Vite build, accounting reconciliation and tax compliance validation have not been run in this environment.

# Automation UI/UX updates

## Changes
- Removed the duplicate workflow-card hub from the Automation page. The Automation sidebar submenu is now the single workflow navigation.
- TallyPrime sidebar heading no longer receives the active highlight while the current route is `/tally/automations`; Automation remains highlighted instead.
- Cash-flow mapping now loads the Tally ledger list and displays ledger name, parent group, opening balance and closing balance. The administrator selects Operating, Investing, Financing or Unclassified from a dropdown and saves. No JSON editing is required.
- TDS reconciliation now uses a guided form for PAN, TDS section and challan aggregate amount. Rows can be added and removed before running reconciliation; no JSON is required.
- Added pagination (10 rows per page) to cash-flow ledger mapping, TDS/GST/debtor result tables, and the Financial Reports table.

## Notes
- Cash-flow classification is based on exact ledger-name mapping and remains subject to accountant review. The underlying endpoint still calculates ledger opening-to-closing movement; this is not a fully transaction-classified statutory cash-flow statement.
- TDS reconciliation remains a PAN/section aggregate comparison. It does not perform full BSR/date/serial-level challan matching or generate a statutory return file.
- The frontend production build could not be completed in this environment because `npm ci` timed out. Run `npm ci` and `npm run build` locally to verify the full build.

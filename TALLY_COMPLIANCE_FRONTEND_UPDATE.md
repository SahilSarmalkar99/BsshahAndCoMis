# TallyPrime Compliance Automation Frontend Update

## Navigation

1. Sign in with a System Administrator account.
2. Open **TallyPrime** in the left navigation.
3. Select **Financial Reports & Compliance**.
4. Use the **Compliance automation centre** cards below the existing six report cards.

## Workflows added

- **Cash-flow mapping**: edit exact ledger-name to Operating/Investing/Financing JSON mappings, save, and inspect category totals and ledger rows.
- **Monthly MIS email**: choose the period and send the management summary to configured recipients. This sends a real email.
- **GST validation**: review basic voucher field and GSTIN-format checks for the selected date range.
- **TDS reconciliation**: paste a JSON array of challan aggregates (`pan`, `section`, `amount`) and run the aggregate comparison.
- **Debtor reminders**: preview overdue bills and email eligibility, then explicitly confirm before sending real reminder emails.
- **Automation settings**: configure monthly recipients, reminder CC, overdue-day threshold and minimum outstanding amount.

## Safety and limitations

- Compliance automation endpoints are administrator-only.
- Email actions send real messages. Test with internal email addresses and a test Tally company first.
- GST validation is basic field validation, not GST portal/GSTR-2B reconciliation or statutory return certification.
- TDS comparison is PAN/section aggregate comparison, not challan-level BSR/date/serial reconciliation or a validated 24Q/26Q/27Q return.
- Cash-flow figures use ledger opening-to-closing movement grouped by the administrator's mappings; they are not a fully classified statutory cash-flow statement.
- The loading treatment is a CSS animated loader with orbiting/glow/sweep effects and reduced-motion support. API calls remain normal request/response calls; this update does not add transport-level HTTP streaming.

## Validation

- `backend/src/tally/complianceController.js` and `backend/src/tally/index.js` passed `node --check`.
- `frontend/src/pages/TallyDataPage.jsx` passed TypeScript JSX transpilation/parsing diagnostics.
- Full Vite production build could not be run because frontend dependencies were not installed; `npm ci` timed out in this environment. Run `npm ci` then `npm run build` locally to complete build verification.

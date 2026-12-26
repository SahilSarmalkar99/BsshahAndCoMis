# TallyPrime Compliance Automation - Test Guide

## Before testing

1. Back up the MIS database and use a TallyPrime test company first.
2. Confirm TallyPrime is running and its HTTP server is enabled on the connector machine.
3. Set the company and Tally URL in Tally Settings.
4. In `backend`, run `npm install` (Nodemailer was added for SMTP delivery).
5. Configure SMTP environment variables as described in `backend/TALLY-AUTOMATION-SETUP.md`.
6. Restart the backend. Use an ADMIN account for these compliance endpoints.

## 1. Cash-flow classification

Configure exact ledger-name mappings using `PUT /api/tally/compliance/config`:

```json
{
  "cashFlowClassifications": {
    "Office Rent": "Operating",
    "Computer Equipment": "Investing",
    "Bank Loan": "Financing"
  },
  "monthlyRecipients": ["finance-test@example.com"],
  "reminderCc": [],
  "reminderMinimumDaysOverdue": 1,
  "reminderMinimumAmount": 0
}
```

Replace sample names with the exact names in your Tally company. Then call:
`GET /api/tally/compliance/cash-flow?from=2026-11-01&to=2026-11-30`

Check Operating, Investing, Financing and Unclassified totals. Every material ledger should be classified by your accountant. Unclassified should be investigated. The current endpoint classifies ledger opening-to-closing balance movement; it is not a cash-flow statement built from transaction-level cash movements, and its ledger balances are not period-filtered. Reconcile with TallyPrime before relying on it.

## 2. GST validation

Call:
`GET /api/tally/compliance/gst-validation?from=2026-11-01&to=2026-11-30`

Check missing/invalid GSTIN, voucher date/number, place of supply, HSN/SAC and tax-rate fields. This is a data-quality check only. It does not compare with GSTR-2B or the GST portal and does not generate a filing-ready GSTR-1/3B.

## 3. TDS and challan comparison

Call:
`POST /api/tally/compliance/tds-reconciliation?from=2026-11-01&to=2026-11-30`
with a JSON body containing test challan aggregates:

```json
{
  "challans": [
    { "pan": "ABCDE1234F", "section": "194C", "amount": 1000 }
  ]
}
```

Compare `tdsAmount`, `challanAmount`, `difference`, and `issues`. Use real verified challan details only for production. Matching is currently PAN + section aggregate amount; BSR/CIN, challan date and serial-level reconciliation are not implemented.

## 4. Monthly MIS email

First configure `monthlyRecipients` with an internal test mailbox. Call:
`POST /api/tally/compliance/monthly-mis/send`

Example body:

```json
{ "to": ["finance-test@example.com"], "from": "2026-11-01", "toDate": "2026-11-30" }
```

Check the mailbox, company name, period, ledger/group/voucher counts and receivable/payable totals. SMTP must be configured. This is an email summary, not a PDF attachment or a scheduled month-end job.

## 5. Debtor reminders

Call `GET /api/tally/compliance/debtor-reminders/preview` first. Check eligible bills, email addresses, overdue days and amounts. If the Tally bill/party export does not contain an email field, the preview reports missing addresses; no email can be sent for those bills.

Only after checking preview and using internal test party data, call:
`POST /api/tally/compliance/debtor-reminders/send`

This sends actual emails. Do not test against real customers without approval. The current reminder is a generic email per eligible outstanding bill and has no automatic recurring schedule or send-history/deduplication control.

## API testing with Postman

Use your normal MIS login token/cookie. Base URL examples assume backend port 5000; replace it with your configured port. All compliance routes are ADMIN-only.

- `GET /api/tally/compliance/config`
- `PUT /api/tally/compliance/config`
- `GET /api/tally/compliance/cash-flow?from=2026-11-01&to=2026-11-30`
- `GET /api/tally/compliance/gst-validation?from=2026-11-01&to=2026-11-30`
- `POST /api/tally/compliance/tds-reconciliation?from=2026-11-01&to=2026-11-30`
- `POST /api/tally/compliance/monthly-mis/send`
- `GET /api/tally/compliance/debtor-reminders/preview`
- `POST /api/tally/compliance/debtor-reminders/send`

## Verification

Run from `backend`:

```bash
node --check src/tally/complianceController.js
node --check src/tally/index.js
node --check src/tally/tallyApiController.js
```

Then run the endpoints against the test company. Syntax checks do not verify live Tally XML field availability, SMTP delivery, tax correctness or statutory compliance.

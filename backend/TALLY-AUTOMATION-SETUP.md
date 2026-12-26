# TallyPrime scheduled automation setup

This release adds scheduled read-only exports and an Admin-only **Run sync now** action. Each completed report is recorded in Sync & Approval History and creates a human review item. No accounting voucher is posted and no GST/TDS return is filed.

## Enable the scheduler

Set this backend environment variable to a value of 5 or more minutes:

```env
TALLY_AUTO_SYNC_INTERVAL_MINUTES=60
```

The scheduler runs on the backend process and begins after the first interval. It exports Company List, Ledger Vouchers, Day Book, Balance Sheet and Profit & Loss. Identical XML exports within 24 hours are skipped. Failures are recorded in synchronization history.

## Network requirement

The backend must be able to reach the configured TallyPrime HTTP endpoint. If MIS is hosted on Render/cloud while TallyPrime is running on an office PC, `127.0.0.1` will point to the cloud container, not the office PC. In that setup, deploy a secure local connector/agent on the office network before enabling scheduled sync. Do not expose TallyPrime port 9000 publicly.

## Approval and posting safeguards

Report approvals are review records only. Tally write APIs remain disabled unless `TALLY_ALLOW_WRITES=true` is explicitly configured. Do not enable writes in production until voucher templates, duplicate prevention, user authorisation, rollback/reversal and test-company validation are complete.

## Not included as automatic filing

GST/TDS portal filing, GSTR-2B reconciliation, debtor payment reminder emails and monthly email distribution require portal data/connectors, recipient/configuration settings and an approved communication workflow. This scheduler does not claim to perform those actions.

## Additional compliance automation (December 2026)

Install the added mail dependency with `npm install` in `backend`. Configure SMTP before sending any emails:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-sender@example.com
SMTP_PASS=your-app-password
SMTP_FROM="Accounts Team <your-sender@example.com>"
```

Do not commit real SMTP credentials. For Gmail, use an app password where supported; do not use the normal account password.

Administrator-only endpoints:
- `GET /api/tally/compliance/config`
- `PUT /api/tally/compliance/config` (cashFlowClassifications exact Tally ledger name -> Operating/Investing/Financing, monthlyRecipients, reminderCc, reminderMinimumDaysOverdue, reminderMinimumAmount)
- `GET /api/tally/compliance/cash-flow?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `GET /api/tally/compliance/gst-validation?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `POST /api/tally/compliance/tds-reconciliation?from=YYYY-MM-DD&to=YYYY-MM-DD` with JSON `{ "challans": [{"pan":"ABCDE1234F","section":"194C","amount":1000}] }`
- `POST /api/tally/compliance/monthly-mis/send` with optional `{ "to": ["finance@example.com"], "from":"YYYY-MM-DD", "toDate":"YYYY-MM-DD" }`
- `GET /api/tally/compliance/debtor-reminders/preview`
- `POST /api/tally/compliance/debtor-reminders/send`

Important: cash-flow classification is ledger-mapping driven and needs accountant-approved mappings. GST validation checks available field presence and GSTIN format; it is not a GST portal/GSTR-2B reconciliation or a certified return. TDS challan matching uses the challan rows supplied to the endpoint and currently matches PAN + section aggregate amounts, not CIN/BSR/date/serial-level challan data. Monthly MIS and debtor reminders require working SMTP. Review reminder preview and test with internal addresses before sending to clients. No endpoint files or submits statutory returns to government portals.

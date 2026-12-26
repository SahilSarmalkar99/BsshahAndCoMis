# TallyPrime Financial Reports & Compliance

## Included
- Financial Reports & Compliance workspace under TallyPrime.
- MIS summary from live Tally groups, ledgers, vouchers and bills.
- Cash/bank balance movement overview.
- Debtors and creditors bill collections.
- GST and TDS voucher-data preparation views.
- Date filters, search and CSV export.
- Uses existing Tally connection and `tally-data` read permission.

## Important accounting limitations
- Cash-flow currently compares opening and closing balances for cash/bank ledgers and lists voucher headers. It is not a classified Ind AS/AS cash-flow statement until the business maps operating, investing and financing ledgers and validates the period movements.
- Debtors/creditors are derived from Tally Bills collection. Ageing is not calculated where due-date / bill-wise data is not returned by Tally.
- GST and TDS screens are preparation extracts only. The current voucher collection does not guarantee all invoice-line tax, HSN/SAC, place-of-supply, deductee, section, challan and deposit fields required by statutory return schemas. Reconcile against native Tally GST/TDS reports and portal data before filing.
- No statutory return is filed and no Tally data is written by these new reports.

## API
`GET /api/tally/api/financial-reports?report=mis|cash-flow|debtors|creditors|gst|tds&from=YYYY-MM-DD&to=YYYY-MM-DD`

Requires the existing `tally-data` read permission (or Admin).

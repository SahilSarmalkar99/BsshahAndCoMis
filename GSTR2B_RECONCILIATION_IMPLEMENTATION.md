# GSTR-2B Reconciliation (Feature 1)

## What is included
- Administrator-only endpoint: `POST /api/tally/compliance/gstr2b/reconcile`.
- Accepts a GST portal GSTR-2B Excel workbook (`.xlsx` or `.xls`, maximum 15 MB) as multipart field `file`, plus `from` and `to` dates.
- Reads supported invoice sheets: B2B, B2BA, CDN/CDNR, CDNRA and import-related sheets when their headers contain supplier GSTIN and invoice number.
- Fetches purchase vouchers from the currently configured TallyPrime company for the selected period.
- Matches using normalized supplier GSTIN + invoice number, then checks invoice date and taxable/IGST/CGST/SGST/cess values with a ₹1 tolerance.
- Returns portal invoices missing in Tally, Tally purchase vouchers missing in GSTR-2B, matches, and review-required records.
- Adds a GSTR-2B Reconciliation workflow to the Automations screen with Excel upload and CSV export.

## How to use
1. Download the GSTR-2B Excel statement from the GST portal.
2. Confirm that the correct company is selected/configured in TallyPrime and the local Tally connector is reachable by the backend.
3. Open TallyPrime → Automations → GSTR-2B reconciliation.
4. Select the return period and upload the portal Excel file.
5. Run reconciliation and review all mismatches/unmatched records. Export the CSV if needed.

## Important limitations
- Current matching is invoice-level by supplier GSTIN + invoice number. Date and tax amount checks follow after the match.
- Amendments, duplicate invoice references, credit/debit note sign treatment, reverse charge, ITC eligibility, IMS actions and GST portal API connectivity are not certified by this first implementation.
- The GSTR-2B workbook layout can vary. The parser scans the first 20 rows for a header row and currently supports common supplier GSTIN, invoice number/date/value, taxable value and tax amount labels.
- This is a review/reconciliation aid, not a GSTN filing or an ITC eligibility decision. Validate the result with the portal and your accountant before claiming ITC.

## Test checklist
- Upload a valid GSTR-2B workbook with B2B invoices.
- Confirm a matching Tally purchase voucher appears as `MATCHED` when GSTIN, invoice number, date and tax amounts agree.
- Change a tax amount and confirm a `REVIEW` record with a tax mismatch.
- Include an invoice absent from Tally and confirm `Missing in Tally purchase vouchers`.
- Include a Tally purchase voucher absent from the workbook and confirm `MISSING_IN_GSTR2B`.
- Test missing file, unsupported extension, invalid date range and malformed/unsupported workbook.
- Verify the company name and voucher data against the selected TallyPrime company.

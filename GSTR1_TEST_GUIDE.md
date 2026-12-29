# GSTR-1 Preparation – Test Guide

## What was added
- Automation > GSTR-1 preparation workflow.
- Date-range selection and live TallyPrime voucher fetch.
- Invoice-level outward supply review with indicative sections: B2B, B2CL, B2CS, EXP and CDNR.
- Summary totals for invoice value, taxable value and tax components.
- HSN/SAC line summary when the Tally voucher export returns inventory entries.
- Basic review flags for missing invoice fields, GSTIN, place of supply and HSN/SAC.
- JSON review export and invoice CSV export.

## Test steps
1. Start TallyPrime on the machine configured as the Tally HTTP connector and open the correct company.
2. Confirm the Tally HTTP service is enabled and the MIS Tally settings point to the reachable connector URL.
3. Start backend and frontend using the existing project setup.
4. Sign in as an administrator (this workflow currently uses the existing administrator-only compliance permission).
5. Open Automation > GSTR-1 preparation.
6. Select a return period that contains known sales invoices, credit/debit notes and exports (if applicable).
7. Click **Fetch & prepare GSTR-1**.
8. Compare invoice numbers, dates, parties, GSTINs, place of supply, taxable values and tax amounts against TallyPrime's native GST reports and source vouchers.
9. Investigate every row with a review issue. Export JSON and CSV for offline review.
10. Test an empty period and a period with missing GST master fields to confirm empty and review states.

## Important limitations
- The output is a preparation/review export, not a GSTN-certified filing JSON and does not submit a return.
- Tally's exact voucher XML shape varies by version and configuration. Confirm that the returned XML contains the requested ledger and inventory entry collections; the parser cannot reconstruct details that Tally does not return.
- HSN/SAC and tax-rate extraction depend on line-level fields returned by the company. Missing line details are explicitly flagged for review.
- B2CL threshold/section classification is indicative and must be checked against current GSTN rules for the selected period, including amendments and special cases.
- This feature has not been tested against the user's live Tally company or a GST portal account. Do not file based only on this output.


## TallyPrime TDL collection-name fix
The GSTR-1 export now uses the TDL-safe collection identifier `GSTR1SalesVoucherExport` (letters/numbers only) for both the request ID and the inline collection definition. This avoids asking TallyPrime to resolve the prior hyphenated display label as a TDL object name. If the earlier modal is still open, dismiss it and restart TallyPrime before retrying the request.

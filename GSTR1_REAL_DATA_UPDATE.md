# GSTR-1 real Tally voucher extraction update

## Changes
- GSTR-1 parser now walks nested Tally XML voucher, ledger-entry and inventory-entry blocks instead of relying on a single flat regular-expression match.
- Extracts invoice date/number, party, GSTIN, place of supply, registration type, party ledger amount, tax ledger amounts and inventory HSN/SAC, quantity, rate and taxable line values when Tally returns them.
- Excludes cancelled and optional vouchers.
- Adds B2B, B2CL, B2CS, export, registered credit/debit note and unregistered credit/debit note group labels, plus section totals and consolidated HSN summary.
- Adds a B2CL threshold option to the parser (default currently 100,000); confirm the applicable threshold and GSTN treatment for the exact return period before filing.
- Frontend displays the consolidated HSN/SAC summary and no longer describes the source as necessarily incomplete. It still requires reconciliation before statutory filing.

## Test
Run from `backend`:

```bash
node --test src/tally/gstr1Parser.test.js
```

The tests use representative synthetic Tally XML to check nested ledger/inventory extraction, tax totals, HSN summary, cancelled voucher exclusion and B2CL grouping. They do not replace a test against the customer's live TallyPrime company.

## Live-data validation still required
The parser can only calculate from fields actually returned by the installed TallyPrime version and company configuration. Compare voucher count, invoice values, taxable values, tax heads, credit/debit notes, exports and HSN totals against TallyPrime's native GSTR-1 report for the same company and return period. Do not submit until those control totals match. GSTN portal submission is not included.

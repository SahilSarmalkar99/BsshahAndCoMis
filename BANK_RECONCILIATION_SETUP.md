# Bank Reconciliation — Feature 2

## UI
Open **Automation → Bank reconciliation**.

## Inputs
- Statement period (from/to)
- Exact bank ledger name as it appears in TallyPrime
- Bank statement file: `.xlsx`, `.xls`, or `.csv`
- Amount tolerance (₹0–₹5)

## Supported statement columns
The workbook parser searches the first 30 rows for a header row containing a date column and either:
- an `Amount` / `Transaction Amount` column, or
- a `Debit` / `Withdrawal` and/or `Credit` / `Deposit` column.

Optional columns: `Reference No` / `UTR No` / `Cheque No` and `Description` / `Narration` / `Particulars`.

## API
`POST /api/tally/compliance/bank-reconcile` (multipart/form-data)

Fields:
- `file`: statement file
- `bankLedger`: exact Tally bank ledger name
- `from`: `YYYY-MM-DD`
- `to`: `YYYY-MM-DD`
- `tolerance`: numeric amount tolerance

Requires an authenticated administrator session.

## Matching behaviour
The backend extracts voucher ledger entries for the selected bank ledger from TallyPrime and matches statement rows by debit/credit direction and amount. It prefers a matching reference, then matching date, then the first remaining candidate. The output marks statement rows as `MATCHED` or `REVIEW`, and Tally rows not matched to the statement as `MISSING_IN_BANK_STATEMENT`.

## Important limitations
- Matching is a suggestion, not a bank-certified reconciliation. Review all matches, especially repeated same-amount transactions.
- Bank statement exports vary by bank. If column headers are not detected, adapt the alias lists in `parseBankStatement`.
- The Tally export must expose `ALLLEDGERENTRIES.LIST` (or legacy `LEDGERENTRIES.LIST`) with the selected bank ledger and signed amount.
- This feature does not create, alter, clear, or post vouchers in TallyPrime.
- No real bank statement or Tally connection was available during this code build, so live reconciliation remains to be tested.

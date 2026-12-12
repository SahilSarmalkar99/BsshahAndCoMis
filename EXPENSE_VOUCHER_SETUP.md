# Expense Voucher and Approval

## Workflow
1. Users with `expense-voucher` create permission can create a voucher.
2. Choose Employee or Third Party as the payee.
3. Add one or more expense lines. Each line stores account head, amount, optional customer, and narration.
4. Select Cash or Cheque. Cheque number is mandatory for cheque payments.
5. Saving generates a yearly reference such as `2026EXPN/000001` and sets the voucher to `PENDING`.
6. Users with `expense-voucher-approval` Read and Update permissions can review pending vouchers. Approval or rejection records the reviewer, timestamp, and remarks.

## Master data
Dropdowns use existing active master endpoints:
- `/masters/employees`
- `/masters/suppliers`
- `/masters/expense-account-heads`
- `/masters/clients`

A regular employee does not need Employee master read permission to submit their own employee voucher; the backend resolves their linked Employee record using the authenticated email.

## Permissions
- Voucher creators: `Expense Voucher` Read + Create (and Update if they may edit pending vouchers).
- Approvers: `Expense Voucher Approval` Read + Update.
- Admin: unrestricted, as before.

## Numbering
Voucher references are generated atomically per calendar year using the existing Sequence collection: `YYYYEXPN/NNNNNN`.

## Notes
- Approval list shows only pending vouchers.
- Approved/rejected vouchers remain in the Expense Voucher register with their final status.
- Approved vouchers cannot be edited through the normal update endpoint.
- This implementation uses the existing generic TransactionRecord collection and transaction APIs; no separate collection or migration is required. Existing generic transaction records remain compatible.

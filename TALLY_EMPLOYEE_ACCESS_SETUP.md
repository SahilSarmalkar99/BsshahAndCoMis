# Tally employee access control

## What changed
- Added a central `TallyEmployeeAccess` MongoDB model keyed by MIS User ID.
- System Admin can list active non-admin employees and grant/revoke each Tally module independently.
- Employees can read their own grants through `GET /api/tally/my-access`.
- Access assignments are persisted in MongoDB, not localStorage.
- Added the Tally Employee Access screen at `/tally/access` for System Admin.
- The Tally page checks centrally stored access before showing a section.

## API
- `GET /api/tally/my-access` — signed-in user reads their own Tally grants.
- `GET /api/tally/employee-access` — System Admin lists active non-admin employees.
- `PUT /api/tally/employee-access/:userId` — System Admin sets `{ "modules": ["invoice-posting", "sync-history"] }`.

Allowed module keys: `customer-ledger`, `activity-ledger`, `charge-ledger`, `expense-ledger`, `invoice-posting`, `expense-posting`, `sync-history`.

## Apply
1. Install backend dependencies if needed: `cd backend && npm install`.
2. Ensure MongoDB is configured and running.
3. Restart backend and frontend.
4. Sign in as System Admin, open Modules → Tally Interface → Tally Employee Access.
5. Select permissions for each employee. Changes are saved immediately.
6. Employees refresh the page (the existing AuthContext also refreshes the user on focus/visibility).

## Security note
System Admin accounts always retain full Tally access. The employee permission API is protected by the existing `authenticate` and `requireAdmin` middleware. Existing voucher posting remains draft-only; this access feature does not enable live writes to Tally.

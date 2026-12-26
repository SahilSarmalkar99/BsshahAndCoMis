# TallyPrime and MIS integration status

## Implemented in this package
- TallyPrime company catalogue can be fetched through the backend connector and selected in Tally Setting.
- Shared company settings are persisted in MongoDB (not browser localStorage).
- Active MIS master records are loaded from existing `/api/masters` endpoints.
- Tally ledgers are fetched for the selected company and offered in a dropdown.
- Customer, sub-activity, charge and expense-ledger mappings are persisted centrally in MongoDB and shared with authorized employees.
- Mapping access uses the existing `User.permissions` records and the Employee Access permission catalog; there is no separate Tally employee-access store or page.
- Mapping create/delete operations enforce the existing module action permissions.
- Tally catalogue reads are read-only. Invoice and expense voucher posting are still draft-only and are not sent to TallyPrime.

## Backend configuration
Set `TALLY_HTTP_URL` to an address reachable from the backend process, for example `http://127.0.0.1:9000` when the backend and TallyPrime run on the same computer. `TALLY_HTTP_TIMEOUT_MS` defaults to 20000.

TallyPrime must be running and its HTTP/XML interface must be enabled. A backend hosted on Render cannot access `127.0.0.1` on an office employee's computer. For a cloud MIS deployment, install a secured local connector/agent on the Tally computer and configure the cloud integration to communicate with that agent. Do not expose the Tally HTTP port publicly.

## Verification boundary
Backend Tally files pass Node.js syntax checks. A live TallyPrime company catalogue fetch, frontend production build, MongoDB integration test and end-to-end browser test require the target environment and were not run here.


## Expanded TallyPrime API integration

The MIS backend now exposes the Node.js Tally API functionality under the authenticated `/api/tally/api` namespace. The UI is grouped under the main **TallyPrime** navigation with Live Data & Reports pages.

Read endpoints:
- `GET /api/tally/api/health`
- `GET /api/tally/api/company`
- `GET /api/tally/api/groups`
- `GET /api/tally/api/groups/ledgers`
- `GET /api/tally/api/groups/:name/ledgers`
- `GET /api/tally/api/ledgers`
- `GET /api/tally/api/ledger/:name`
- `GET /api/tally/api/vouchers`
- `GET /api/tally/api/daybook`
- `GET /api/tally/api/stock-items`
- `GET /api/tally/api/cost-centres`
- `GET /api/tally/api/trial-balance`
- `GET /api/tally/api/reports/profit-loss`
- `GET /api/tally/api/reports/balance-sheet`
- `GET /api/tally/api/outstanding?type=receivable|payable`
- `GET /api/tally/api/openapi.json`

Write endpoints:
- `POST /api/tally/api/ledgers`
- `POST /api/tally/api/vouchers`
- `POST /api/tally/api/raw` (administrator only)

Write operations require the employee `tally-write` permission and `TALLY_ALLOW_WRITES=true`. Raw XML is administrator-only and also requires the write flag. Keep the flag false until voucher/ledger posting has been tested and approved in a non-production Tally company. Tally write access is disabled by default.

The reporting endpoints use the collection fields available from Tally. Trial balance, Profit & Loss and Balance Sheet are derived from ledger balances and group classifications; verify the figures against TallyPrime's native reports before using them for statutory filing or final accounts. The daybook endpoint currently returns voucher header fields; detailed voucher-line expansion from the source API is not yet fully ported.


## Live Data & Reports fetch correction

Fixed the Tally collection export request format so the connector sends `TALLYREQUEST=Export` with `TYPE=Collection`, places the TDL collection definition in the expected `DESC` structure, and includes the saved company/date variables. Fixed XML collection parsing so tag boundaries, nested field values and `NAME` attributes are correctly read (including amount values carried with XML attributes). This addresses the prior issue where the Live Data & Reports pages could return empty results even when TallyPrime responded.

## Account Explorer folder navigation

The separate Companies, Account Groups, Ledgers & Balances, and Group-wise Ledger Mapping sidebar entries have been consolidated into **Account Explorer**. The explorer loads Tally groups and ledgers, displays top-level parent folders, opens child groups inside a selected parent, and shows ledger details and balances inside a selected group. Breadcrumb navigation and search are included. Other transaction and report pages remain available separately.

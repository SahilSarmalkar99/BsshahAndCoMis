# MIS System

A React/Vite frontend and Node/Express/MongoDB backend with JWT authentication, role-based master permissions, and responsive master navigation.

## Recent master updates
- Master navigation uses compact grouped submenu entries with divider lines.
- Client master: name, group (Client Group Co.), status, address, state, contact mobile, email and GST number.
- Sub-Activity: searchable Activity and HSN/SAC selectors.
- Assignment Class: four default classes are seeded automatically. Admins can add additional classes.
- HSN/SAC: manual code entry with description, code type and GST rates; Excel/CSV and selectable-text PDF import is available from the HSN/SAC page. Excel/CSV should include Code, Description, GST Rate and preferably Code Type (HSN/SAC). PDF import expects rows in `code description rate` format; scanned/image-only PDFs require OCR and are not parsed by this import.
- Designation: searchable Department selector.
- Employee: name, class, designation, department, qualification, DOB, DOJ, article start date, bank account number, bank name and work time. Only ADMIN can create, edit or deactivate employee master records; employee bank account number is returned only to admins.

## Backend
```bash
cd backend
npm install
copy .env.example .env
# Set MONGODB_URI, JWT_SECRET and admin credentials in .env
npm run dev
```

## Frontend
```bash
cd frontend
npm install
copy .env.example .env
# Set VITE_API_URL=http://localhost:5000/api
npm run dev
```

Default local frontend: http://localhost:5173

Change the example admin password and JWT secret before deployment. The HSN/SAC importer currently handles tabular Excel/CSV and text-based PDFs; it does not OCR scanned PDFs. Validate imported tax rates against your approved tax master before using them for billing.


## TallyPrime Windows Connector (Render deployment)

This repository now includes `connector/`, a Windows-side agent that lets the existing Render
backend reach the office PC's local TallyPrime HTTP/XML server without exposing port 9000 publicly.

### Architecture
Render backend creates a persistent MongoDB connector job → Windows connector polls the backend
over HTTPS → connector posts the approved read-only XML request to `http://127.0.0.1:9000` →
connector returns Tally's XML response → the existing MIS Tally service continues parsing it.

### Render setup
1. In Render → backend service → Environment, set `TALLY_AGENT_TOKEN` to a unique random secret
   of at least 32 characters. Use the same value on the Windows connector.
2. Set `TALLY_AGENT_MODE=true`.
3. Set `TALLY_AGENT_JOB_TIMEOUT_MS=90000`.
4. Keep `TALLY_HTTP_URL` as a local fallback only; in agent mode the backend does not connect to it.
5. Deploy the backend. MongoDB must be reachable from Render because connector jobs are stored in
   the `TallyAgentJob` collection.

### Windows setup
1. Install Node.js 20+ on the computer where TallyPrime is running.
2. Enable TallyPrime's HTTP/XML server on port 9000 and open the required company.
3. Extract/copy the `connector` directory to `C:\\BSSCO\\TallyPrimeConnector`.
4. In PowerShell, run:
   ```powershell
   cd C:\\BSSCO\\TallyPrimeConnector
   Copy-Item .env.example .env
   notepad .env
   npm install
   npm run check
   Test-NetConnection 127.0.0.1 -Port 9000
   npm start
   ```
5. Set `BACKEND_URL` to the Render service origin (without `/api`), and set
   `TALLY_AGENT_TOKEN` to the exact Render value. Do not commit `.env`.

### Verification
With the connector running, open the MIS Tally module and test Company, Groups and Ledgers.
The existing API calls use `requestTally`; in agent mode those requests are queued in MongoDB and
executed by the Windows connector. Test compliance and reports only after the master catalog works.

### Important limitations / security
- The connector is outbound-only; do not port-forward or publicly expose Tally port 9000.
- The new queue is persistent in MongoDB and expires old jobs using a TTL index.
- Connector requests are authenticated with the existing `TALLY_AGENT_TOKEN` Bearer scheme.
- The current agent channel is intended for the backend's existing read-only Tally XML operations.
  Raw XML writes remain disabled by default (`TALLY_ALLOW_WRITES=false`) and are not routed through
  this job queue.
- Ensure only trusted ADMIN/backend code paths can generate Tally requests. Add rate limits and
  operational monitoring before broad production use.
- A single connector currently claims one job at a time. For multiple office PCs/companies, add
  company-to-connector routing and explicit connector registration/ownership before enabling them.
- MongoDB TTL cleanup is asynchronous; expired jobs are also excluded from claims.

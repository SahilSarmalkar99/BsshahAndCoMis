# BSSCO TallyPrime Windows Connector

This agent runs on the Windows PC where TallyPrime is installed. It polls your Render backend
over HTTPS and forwards backend-generated Tally XML requests to local TallyPrime at
`http://127.0.0.1:9000`. Tally's XML response is returned to the backend.

## Prerequisites
- Node.js 20+
- TallyPrime running on the same PC, company open
- TallyPrime HTTP/XML server enabled on port 9000
- Render backend deployed with this repository's connector routes
- Backend `TALLY_AGENT_TOKEN` and local token identical (32+ characters)

## Install
```powershell
cd C:\BSSCO\TallyPrimeConnector
Copy-Item .env.example .env
notepad .env
npm install
npm run check
Test-NetConnection 127.0.0.1 -Port 9000
npm start
```

Set `BACKEND_URL` to the Render origin without `/api`. Never expose port 9000 publicly.
Do not commit `.env`.

## Render variables
```env
TALLY_AGENT_TOKEN=your-unique-secret-at-least-32-characters
TALLY_AGENT_MODE=true
TALLY_AGENT_JOB_TIMEOUT_MS=90000
```

Use exactly the same token in connector `.env`.

## How to test
1. Start TallyPrime and load the target company.
2. Confirm the port test succeeds.
3. Start this connector.
4. Open the MIS Tally module and test Company, Groups and Ledgers.
5. Check Render logs for `/api/tally/agent/heartbeat` and `/api/tally/agent/jobs/next`.
6. Confirm the response data matches TallyPrime.

If connector heartbeat works but report requests time out, check that the backend has
`TALLY_AGENT_MODE=true`, the connector is running, and the Render service can access MongoDB.

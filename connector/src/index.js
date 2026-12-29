require('dotenv').config();
const os = require('node:os');

const backend = String(process.env.BACKEND_URL || '').replace(/\/+$/, '');
const token = process.env.TALLY_AGENT_TOKEN || '';
const connectorId = process.env.CONNECTOR_ID || 'office-pc';
const tallyUrl = process.env.TALLY_URL || 'http://127.0.0.1:9000';
const pollMs = Number(process.env.POLL_INTERVAL_MS || 3000);
const heartbeatMs = Number(process.env.HEARTBEAT_INTERVAL_MS || 30000);
const timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS || 60000);

if (!backend || (!backend.startsWith('https://') && !/localhost|127\.0\.0\.1/.test(backend))) {
  throw new Error('BACKEND_URL must be your HTTPS Render backend URL.');
}
if (token.length < 32) throw new Error('TALLY_AGENT_TOKEN must be at least 32 characters.');
if (!/^http:\/\/(127\.0\.0\.1|localhost):9000$/.test(tallyUrl)) throw new Error('TALLY_URL must be local TallyPrime at port 9000.');

const headers = {
  'content-type': 'application/json',
  authorization: `Bearer ${token}`,
  'x-connector-id': connectorId
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let stop = false;
let lastHeartbeat = 0;

async function call(path, body = {}) {
  const response = await fetch(`${backend}/api/tally/agent${path}`, {
    method: 'POST', headers, body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!response.ok) throw new Error(`Backend ${response.status}: ${JSON.stringify(data).slice(0,1000)}`);
  return data;
}

async function sendToTally(xml) {
  const response = await fetch(tallyUrl, {
    method: 'POST',
    headers: { 'content-type': 'text/xml; charset=utf-8', accept: 'text/xml' },
    body: xml,
    signal: AbortSignal.timeout(timeoutMs)
  });
  const result = await response.text();
  if (!response.ok) throw new Error(`TallyPrime HTTP ${response.status}: ${result.slice(0,800)}`);
  if (!result.trim()) throw new Error('TallyPrime returned an empty response.');
  const err = result.match(/<(?:LINEERROR|ERROR)>([\s\S]*?)<\/(?:LINEERROR|ERROR)>/i);
  if (err) throw new Error(err[1].replace(/<[^>]+>/g,'').trim());
  return result;
}

async function main() {
  console.log(`BSSCO TallyPrime connector ${connectorId}`);
  console.log(`Backend: ${backend}`);
  console.log(`Local Tally: ${tallyUrl}`);
  console.log('Polling started. Press Ctrl+C to stop.');
  while (!stop) {
    try {
      if (Date.now() - lastHeartbeat >= heartbeatMs) {
        await call('/heartbeat', { hostname: os.hostname(), platform: os.platform(), node: process.version });
        console.log(`[${new Date().toISOString()}] connector heartbeat OK`);
        lastHeartbeat = Date.now();
      }
      const data = await call('/jobs/next');
      if (data.job) {
        const id = data.job.id;
        console.log(`Executing Tally job ${id}`);
        try {
          const tallyResponse = await sendToTally(data.job.tallyXml);
          await call(`/jobs/${encodeURIComponent(id)}/result`, { status: 'succeeded', tallyResponse });
          console.log(`Job ${id} succeeded.`);
        } catch (error) {
          await call(`/jobs/${encodeURIComponent(id)}/result`, { status: 'failed', error: error.message });
          console.error(`Job ${id} failed: ${error.message}`);
        }
      }
    } catch (error) {
      console.error(`[${new Date().toISOString()}] connector error: ${error.message}`);
      await sleep(Math.min(pollMs * 4, 15000));
    }
    await sleep(pollMs);
  }
}
process.on('SIGINT', () => { stop = true; console.log('Stopping connector...'); });
process.on('SIGTERM', () => { stop = true; });
main().catch(error => { console.error(error); process.exit(1); });

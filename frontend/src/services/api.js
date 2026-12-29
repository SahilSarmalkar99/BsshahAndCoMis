import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("mis_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("mis_token");
      localStorage.removeItem("mis_user");
      if (window.location.pathname !== "/login") window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export default api;


// Read authenticated NDJSON batches from the Tally streaming endpoint.
export async function streamTally(path, params = {}, onBatch = () => {}, onStart = () => {}) {
  const token = localStorage.getItem('mis_token');
  const base = api.defaults.baseURL.replace(/\/+$/, '');
  const query = new URLSearchParams(Object.entries(params).filter(([,v]) => v !== undefined && v !== null && v !== '').map(([k,v]) => [k, String(v)]));
  const response = await fetch(`${base}/tally/api/stream/${path}${query.size ? `?${query}` : ''}`, {
    headers: { Accept:'application/x-ndjson', ...(token ? { Authorization:`Bearer ${token}` } : {}) }
  });
  if (!response.ok) {
    let message = `Tally request failed (${response.status}).`;
    try { const body = await response.json(); message = body.message || message; } catch {}
    throw new Error(message);
  }
  if (!response.body) throw new Error('This browser does not support streamed Tally responses.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream:!done });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.type === 'start') onStart(event);
      else if (event.type === 'batch') onBatch(event);
      else if (event.type === 'error') throw new Error(event.message || 'Tally streaming failed.');
    }
    if (done) break;
  }
  if (buffer.trim()) {
    const event = JSON.parse(buffer);
    if (event.type === 'batch') onBatch(event);
    if (event.type === 'error') throw new Error(event.message || 'Tally streaming failed.');
  }
}

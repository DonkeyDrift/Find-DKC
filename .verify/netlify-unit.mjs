import fs from 'node:fs';

const results = [];
function check(name, ok) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
}

const adapterPath = 'netlify/functions/_adapter.mjs';
if (!fs.existsSync(adapterPath)) {
  check('Netlify adapter exists', false);
  console.log('\n== 0/1 项通过 ==');
  process.exit(1);
}

const { adaptWithStore } = await import('../netlify/functions/_adapter.mjs');
const { onRequestPost: reportPost, onRequestOptions: reportOptions } = await import('../functions/report.js');
const { onRequestGet: devicesGet, onRequestOptions: devicesOptions } = await import('../functions/devices.js');
const { onRequestGet: pushKeyGet, onRequestOptions: pushKeyOptions } = await import('../functions/push/key.js');

function makeStore() {
  const map = new Map();
  return {
    map,
    async setJSON(key, value) {
      map.set(key, structuredClone(value));
    },
    async get(key) {
      return map.has(key) ? structuredClone(map.get(key)) : null;
    },
    async delete(key) {
      map.delete(key);
    },
    async list({ prefix = '' } = {}) {
      return { blobs: [...map.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) };
    },
  };
}

function context(ip, pending = []) {
  return { ip, waitUntil: (promise) => pending.push(Promise.resolve(promise)) };
}

function post(path, body) {
  return new Request(`https://find-dkc-api.netlify.app${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const store = makeStore();
const pending = [];
const report = adaptWithStore(reportPost, reportOptions, store);
const reportResponse = await report(post('/report', {
  device_id: 'TONY007',
  type: 'dd',
  lan_ip: '192.168.3.53',
  port: 8000,
  hostname: 'TONY007',
  version: '1.0.0',
}), context('203.0.113.10', pending));
await Promise.all(pending);
const record = JSON.parse(store.map.get('dev:TONY007').value);
check('POST /report returns success', reportResponse.status === 200 && (await reportResponse.json()).ok === true);
check('Report stores the trusted Netlify client IP', record.egress_ip === '203.0.113.10');
check('Reports receive an expiration timestamp', Number.isFinite(store.map.get('dev:TONY007').expiresAt));

const devices = adaptWithStore(devicesGet, devicesOptions, store);
const sameNetworkResponse = await devices(new Request('https://find-dkc-api.netlify.app/devices'), context('203.0.113.10'));
const sameNetwork = await sameNetworkResponse.json();
check('GET /devices returns a nearby device', sameNetwork.devices.length === 1 && sameNetwork.devices[0].device_id === 'TONY007');
check('Device response never exposes the egress IP', !Object.hasOwn(sameNetwork.devices[0], 'egress_ip'));

const otherNetworkResponse = await devices(new Request('https://find-dkc-api.netlify.app/devices'), context('198.51.100.20'));
check('GET /devices hides other networks', (await otherNetworkResponse.json()).devices.length === 0);

store.map.get('dev:TONY007').expiresAt = Date.now() - 1;
const expiredResponse = await devices(new Request('https://find-dkc-api.netlify.app/devices'), context('203.0.113.10'));
check('Expired device records are hidden', (await expiredResponse.json()).devices.length === 0);
check('Expired device records are deleted', !store.map.has('dev:TONY007'));

const preflight = await devices(new Request('https://find-dkc-api.netlify.app/devices', { method: 'OPTIONS' }), context('203.0.113.10'));
check('OPTIONS supports cross-origin GitHub Pages requests', preflight.status === 204 && preflight.headers.get('Access-Control-Allow-Origin') === '*');

const pushKey = adaptWithStore(pushKeyGet, pushKeyOptions, makeStore(), { VAPID_PUBLIC_KEY: 'test-public-key' });
const keyResponse = await pushKey(new Request('https://find-dkc-api.netlify.app/push/key'), context('203.0.113.10'));
check('Push key endpoint reads Netlify environment variables', keyResponse.status === 200 && (await keyResponse.json()).key === 'test-public-key');

const failed = results.filter((result) => !result.ok);
console.log(`\n== ${results.length - failed.length}/${results.length} 项通过 ==`);
process.exitCode = failed.length ? 1 : 0;

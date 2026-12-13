const results = [];
function check(name, ok) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
}

const { onRequestPost: reportPost, onRequestOptions: reportOptions } = await import('../functions/report.js');
const { onRequestGet: devicesGet, onRequestOptions: devicesOptions } = await import('../functions/devices.js');
const { onRequestGet: pushKeyGet } = await import('../functions/push/key.js');

function makeKv() {
  const map = new Map();
  const writes = [];
  return {
    map,
    writes,
    async get(key) { return map.has(key) ? map.get(key) : null; },
    async put(key, value, options) { map.set(key, String(value)); writes.push({ key, options }); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '' } = {}) {
      const keys = [...map.keys()].filter((key) => key.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

function request(path, ip, init = {}) {
  return new Request(`https://find-dkc-eok.pages.dev${path}`, {
    ...init,
    headers: { ...(init.headers || {}), 'CF-Connecting-IP': ip },
  });
}

const kv = makeKv();
const pending = [];
const reportResponse = await reportPost({
  request: request('/report', '203.0.113.10', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_id: 'TONY007', type: 'dd', lan_ip: '192.168.3.53', port: 8000 }),
  }),
  env: { FIND_CAR_KV: kv },
  waitUntil: (promise) => pending.push(Promise.resolve(promise)),
});
await Promise.all(pending);
const record = JSON.parse(kv.map.get('dev:TONY007'));
check('POST /report returns success', reportResponse.status === 200 && (await reportResponse.json()).ok === true);
check('Report stores the trusted Cloudflare client IP', record.egress_ip === '203.0.113.10');
check('Online records keep the 900 second TTL', kv.writes[0].options.expirationTtl === 900);

const sameNetworkResponse = await devicesGet({ request: request('/devices', '203.0.113.10'), env: { FIND_CAR_KV: kv } });
const sameNetwork = await sameNetworkResponse.json();
check('GET /devices returns a nearby device', sameNetwork.devices.length === 1 && sameNetwork.devices[0].device_id === 'TONY007');
check('Device response never exposes the egress IP', !Object.hasOwn(sameNetwork.devices[0], 'egress_ip'));

const otherNetworkResponse = await devicesGet({ request: request('/devices', '198.51.100.20'), env: { FIND_CAR_KV: kv } });
check('GET /devices hides other networks', (await otherNetworkResponse.json()).devices.length === 0);

const allowedResponse = await devicesGet({
  request: request('/devices', '198.51.100.20'),
  env: { FIND_CAR_KV: kv, FIND_CAR_ALLOWED_IDS: 'TONY007,9451dc48f530' },
});
check('Allowlisted devices work across different public egresses', (await allowedResponse.json()).devices.length === 1);

const excludedResponse = await devicesGet({
  request: request('/devices', '198.51.100.20'),
  env: { FIND_CAR_KV: kv, FIND_CAR_ALLOWED_IDS: 'some-other-device' },
});
check('Non-allowlisted devices stay hidden', (await excludedResponse.json()).devices.length === 0);

const preflight = await devicesOptions();
check('OPTIONS supports cross-origin GitHub Pages requests', preflight.status === 204 && preflight.headers.get('Access-Control-Allow-Origin') === '*');

const keyResponse = await pushKeyGet({ env: { VAPID_PUBLIC_KEY: 'test-public-key' } });
check('Push key endpoint reads Cloudflare secrets', keyResponse.status === 200 && (await keyResponse.json()).key === 'test-public-key');

const failed = results.filter((result) => !result.ok);
console.log(`\n== ${results.length - failed.length}/${results.length} 项通过 ==`);
process.exitCode = failed.length ? 1 : 0;

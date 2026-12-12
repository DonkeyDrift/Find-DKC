import { getStore } from '@netlify/blobs';

const STORE_OPTIONS = {
  name: 'find-car',
  consistency: 'strong',
  region: 'ap-southeast-1',
};

export function makeNetlifyKv(store) {
  return {
    async get(key) {
      const entry = await store.get(key, { type: 'json' });
      if (!entry || typeof entry.value !== 'string') return null;
      if (Number.isFinite(entry.expiresAt) && entry.expiresAt <= Date.now()) {
        try {
          await store.delete(key);
        } catch (err) {
          console.error('Expired blob cleanup failed:', err);
        }
        return null;
      }
      return entry.value;
    },
    async put(key, value, options = {}) {
      const ttl = Number(options.expirationTtl);
      const expiresAt = Number.isFinite(ttl) && ttl > 0 ? Date.now() + ttl * 1000 : null;
      await store.setJSON(key, { value: String(value), expiresAt });
    },
    async delete(key) {
      await store.delete(key);
    },
    async list({ prefix = '' } = {}) {
      const { blobs } = await store.list({ prefix });
      return {
        keys: blobs.map(({ key }) => ({ name: key })),
        list_complete: true,
      };
    },
  };
}

export function adaptWithStore(onRequest, onOptions, store, env = {}) {
  const kv = makeNetlifyKv(store);
  return async (request, context) => {
    if (request.method === 'OPTIONS') return onOptions();
    const headers = new Headers(request.headers);
    headers.set('X-FindCar-Client-IP', context.ip || '');
    const adaptedRequest = new Request(request, { headers });
    return onRequest({
      request: adaptedRequest,
      env: { ...env, FIND_CAR_KV: kv },
      waitUntil: context.waitUntil?.bind(context),
    });
  };
}

export function adapt(onRequest, onOptions) {
  return adaptWithStore(onRequest, onOptions, getStore(STORE_OPTIONS), process.env);
}

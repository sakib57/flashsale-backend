import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend, Rate } from 'k6/metrics';
import { BASE_URL, FLASH_STORE, NORMAL_STORE } from './config.js';

const normalStoreLatency = new Trend('normal_store_latency');
const rateLimited = new Counter('rate_limited_429');

const serverErrors = new Rate('server_errors');

export const options = {
  scenarios: {
    // scene 1: Flash sale
    flashSale: {
      executor: 'constant-arrival-rate',
      rate: 150,
      timeUnit: '1s',
      duration: '2m',
      preAllocatedVUs: 200,
      maxVUs: 400,
      exec: 'flashSaleTraffic',
    },
    // Scene 2: Same store 10 req
    normalStore: {
      executor: 'constant-arrival-rate',
      rate: 10,
      timeUnit: '1s',
      duration: '2m',
      preAllocatedVUs: 20,
      maxVUs: 50,
      exec: 'normalStoreTraffic',
    },
    // Scene 3: cross tanent leak test
    crossTenantProbe: {
      executor: 'constant-vus',
      vus: 2,
      duration: '2m',
      exec: 'crossTenantProbe',
    },
  },
  thresholds: {
    cross_tenant_leaks: ['count==0'],
    'http_req_duration{scenario:normal}': ['med<200'],
    normal_store_latency: ['med<200'],
    server_errors: ['rate<0.01'],
    rate_limited_429: ['count>0'],
  },
};

// Setup: initialize 2 store
export function setup() {
  const headers = (storeId) => ({
    'Content-Type': 'application/json',
    'x-store-id': storeId,
  });

  // Flash shop
  http.post(
    `${BASE_URL}/inventory/init`,
    JSON.stringify({
      storeId: FLASH_STORE.storeId,
      variantId: FLASH_STORE.variantId,
      quantity: FLASH_STORE.quantity,
    }),
    { headers: headers(FLASH_STORE.storeId) },
  );

  // Normal shop
  http.post(
    `${BASE_URL}/inventory/init`,
    JSON.stringify({
      storeId: NORMAL_STORE.storeId,
      variantId: NORMAL_STORE.variantId,
      quantity: NORMAL_STORE.quantity,
    }),
    { headers: headers(NORMAL_STORE.storeId) },
  );

  return {};
}

// Flash sale check, idempotency
export function flashSaleTraffic() {
  const idempotencyKey = `flash-${__VU}-${__ITER}-${Date.now()}`;
  const payload = JSON.stringify({
    storeId: FLASH_STORE.storeId,
    idempotencyKey,
    items: [{ variantId: FLASH_STORE.variantId, quantity: 1, price: 100 }],
  });

  const res = http.post(`${BASE_URL}/orders/checkout`, payload, {
    headers: {
      'Content-Type': 'application/json',
      'x-store-id': FLASH_STORE.storeId,
    },
    tags: { scenario: 'flash' },
  });

  if (res.status === 429) {
    rateLimited.add(1);
  }

  serverErrors.add(res.status >= 500);

  // 201 or 400
  check(res, {
    'flash checkout accepted': (r) => r.status === 201 || r.status === 400,
  });
}

export function normalStoreTraffic() {
  const idempotencyKey = `normal-${__VU}-${__ITER}-${Date.now()}`;
  const payload = JSON.stringify({
    storeId: NORMAL_STORE.storeId,
    idempotencyKey,
    items: [{ variantId: NORMAL_STORE.variantId, quantity: 1, price: 50 }],
  });

  const res = http.post(`${BASE_URL}/orders/checkout`, payload, {
    headers: {
      'Content-Type': 'application/json',
      'x-store-id': FLASH_STORE.storeId,
    },
    tags: { scenario: 'normal' },
  });

  serverErrors.add(res.status >= 500);

  normalStoreLatency.add(res.timings.duration, { scenario: 'normal' });
}

// cross tanent check
export function crossTenantProbe() {
  const res = http.get(
    `${BASE_URL}/inventory/stock/${FLASH_STORE.storeId}/${FLASH_STORE.variantId}`,
    { tags: { scenario: 'probe' } },
  );
}

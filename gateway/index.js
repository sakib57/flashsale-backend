const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const app = express();

const storeToPod = {
  'store-flash': process.env.POD1_URL || 'http://localhost:3001',
  'store-a': process.env.POD1_URL || 'http://localhost:3001',
  'store-normal': process.env.POD2_URL || 'http://localhost:3002',
  'store-b': process.env.POD2_URL || 'http://localhost:3002',
};

function resolveStoreId(req) {
  return req.headers['x-store-id'] || req.hostname.split('.')[0];
}

const tenantLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 3000,
  keyGenerator: (req) => {
    if (req.headers['x-store-id']) return req.headers['x-store-id'];
    return ipKeyGenerator(req.ip);
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Gateway rate limit exceeded',
      storeId: req.headers['x-store-id'],
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(tenantLimiter);

// Proxy pre-build
const proxies = {};
for (const [storeId, podUrl] of Object.entries(storeToPod)) {
  proxies[storeId] = createProxyMiddleware({
    target: podUrl,
    changeOrigin: true,
    proxyTimeout: 60000,
    timeout: 60000,
    onError: (err, req, res) => {
      console.error('Proxy error:', err.message, 'store:', storeId);
      res.status(502).json({ error: 'Pod unavailable', pod: podUrl });
    },
  });
}

app.use((req, res, next) => {
  const storeId = resolveStoreId(req);
  const proxy = proxies[storeId];
  if (!proxy)
    return res.status(404).json({ error: `Unknown store: ${storeId}` });
  req.headers['x-store-id'] = storeId;
  return proxy(req, res, next);
});

app.listen(3000, () => console.log('Gateway on :3000'));

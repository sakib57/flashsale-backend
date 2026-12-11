const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();

// storeId → Pod URL (docker-compose-service name)
const storeToPod = {
  'store-flash': process.env.POD1_URL || 'http://localhost:3001',
  'store-a': process.env.POD1_URL || 'http://localhost:3001',
  'store-normal': process.env.POD2_URL || 'http://localhost:3002',
  'store-b': process.env.POD2_URL || 'http://localhost:3002',
};

function resolveStoreId(req) {
  return req.headers['x-store-id'] || req.hostname.split('.')[0];
}

const proxies = {};
for (const [storeId, podUrl] of Object.entries(storeToPod)) {
  proxies[storeId] = createProxyMiddleware({
    target: podUrl,
    changeOrigin: true,
    onError: (err, req, res) => {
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

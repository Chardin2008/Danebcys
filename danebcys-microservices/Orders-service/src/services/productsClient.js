// Client HTTP vers Products-service:3004 (stock, détails produit)
const http = require('http');
const https = require('https');
const env = require('../config/env');

// Récupère un produit via products-service:3004 GET /api/v1/products/:productId.
function fetchProduct(productId) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${env.PRODUCTS_SERVICE_URL}/api/v1/products/${productId}`);
    const transport = url.protocol === 'https:' ? https : http;

    const req = transport.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'GET',
        headers: {
          'X-Service-Key': env.INTER_SERVICE_KEY || ''
        }
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode !== 200) {
            return reject(new Error(`Products: ${res.statusCode}`));
          }
          try {
            const json = JSON.parse(data);
            resolve(json.product || json);
          } catch {
            reject(new Error('Invalid Products response'));
          }
        });
      }
    );

    req.on('error', reject);
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error('Products timeout'));
    });
    req.end();
  });
}

// Liste les produits d'un vendeur via products-service:3004 GET /internal/products/seller/:sellerId/ids.
function getSellerProductIds(sellerId) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${env.PRODUCTS_SERVICE_URL}/internal/products/seller/${sellerId}/ids`);
    const transport = url.protocol === 'https:' ? https : http;

    const req = transport.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'GET',
        headers: { 'X-Service-Key': env.INTER_SERVICE_KEY || '' }
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 400) return reject(new Error(`Products: ${res.statusCode}`));
          try {
            const json = JSON.parse(data);
            resolve(json.productIds || []);
          } catch {
            reject(new Error('Invalid Products response'));
          }
        });
      }
    );
    req.on('error', reject);
    req.setTimeout(5000, () => { req.destroy(); reject(new Error('Products timeout')); });
    req.end();
  });
}

// Met à jour le stock via products-service:3004 PUT /internal/products/:productId/stock.
function updateStock(productId, quantityDelta) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${env.PRODUCTS_SERVICE_URL}/internal/products/${productId}/stock`);
    const transport = url.protocol === 'https:' ? https : http;

    const body = JSON.stringify({ quantity: quantityDelta });

    const req = transport.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname,
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'X-Service-Key': env.INTER_SERVICE_KEY || ''
        }
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 400) {
            return reject(new Error(`Products stock: ${res.statusCode}`));
          }
          resolve();
        });
      }
    );

    req.on('error', reject);
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error('Products timeout'));
    });
    req.write(body);
    req.end();
  });
}

module.exports = { fetchProduct, updateStock, getSellerProductIds };

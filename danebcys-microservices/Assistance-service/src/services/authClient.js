// Client HTTP vers auth-service:3001
const env = require('../config/env');

// Appel HTTP vers Auth-service
function callAuth(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, env.AUTH_SERVICE_URL);
    const mod = url.protocol === 'https:' ? require('https') : require('http');

    const opts = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Key': env.INTER_SERVICE_KEY,
        ...headers
      }
    };

    const req = mod.request(opts, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) {
            const err = new Error(parsed.error || 'Erreur service auth');
            err.statusCode = res.statusCode;
            return reject(err);
          }
          resolve(parsed);
        } catch {
          reject(new Error('Réponse auth invalide'));
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Valide un token JWT — Auth-service POST /internal/validate-token
async function validateToken(accessToken) {
  return callAuth('POST', '/internal/validate-token', { accessToken });
}

module.exports = { callAuth, validateToken };

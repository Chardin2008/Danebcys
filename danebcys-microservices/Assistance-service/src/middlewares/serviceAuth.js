// Vérifie la clé X-Service-Key pour les routes /internal
const crypto = require('crypto');
const env = require('../config/env');

// Compare deux chaînes sans fuite de timing
function safeCompare(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Vérifie l'en-tête X-Service-Key pour les appels inter-services
function serviceAuth(req, res, next) {
  const key = req.headers['x-service-key'];

  if (!key) {
    return res.status(401).json({ error: 'Header X-Service-Key manquant' });
  }

  if (!safeCompare(key, env.INTER_SERVICE_KEY)) {
    return res.status(403).json({ error: 'Clé de service invalide' });
  }

  req.isService = true;
  next();
}

module.exports = { serviceAuth, safeCompare };

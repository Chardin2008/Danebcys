// Vérifie la clé X-Service-Key pour les routes /internal
const crypto = require('crypto');
const env = require('../config/env');

// Compare deux clés sans révéler laquelle est fausse (évite les attaques par timing).
function safeCompare(a, b) {
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Vérifie la clé X-Service-Key pour les appels entre microservices.
function serviceAuth(req, res, next) {
  if (!req.headers['x-service-key']) {
    return res.status(401).json({ error: 'Header X-Service-Key manquant' });
  }
  if (!env.INTER_SERVICE_KEY) {
    return res.status(500).json({ error: 'INTER_SERVICE_KEY non configurée' });
  }
  if (safeCompare(req.headers['x-service-key'], env.INTER_SERVICE_KEY) !== true) {
    return res.status(403).json({ error: 'Clé de service invalide' });
  }

  req.isService = true;
  next();
}

module.exports = { serviceAuth, safeCompare };

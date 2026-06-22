// Vérifie le jeton Bearer via auth-service:3001
const { validateToken } = require('../services/authClient');
const { UnauthorizedError } = require('../utils/errors');

// Vérifie le Bearer token via Auth-service POST /internal/validate-token
async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Token manquant');
    }

    const token = header.split(' ')[1];
    const result = await validateToken(token);

    if (!result.valid) {
      throw new UnauthorizedError(result.error || 'Token invalide');
    }

    req.user = {
      id: result.user.id,
      email: result.user.email,
      role: result.user.role
    };

    next();
  } catch (err) {
    if (err.statusCode) return next(err);
    next(new UnauthorizedError('Token invalide ou expiré'));
  }
}

module.exports = { authenticate };

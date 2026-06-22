// Vérifie que l'utilisateur connecté a le rôle administrateur
const { ForbiddenError } = require('../utils/errors');

// Accès réservé au rôle admin
function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new ForbiddenError('Accès réservé aux administrateurs'));
  }
  next();
}

// Vérifie que l'utilisateur a un des rôles autorisés
function requireRole(roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ForbiddenError(`Rôle requis : ${roles.join(', ')}`));
    }
    next();
  };
}

module.exports = { requireAdmin, requireRole };

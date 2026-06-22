// Lit l'utilisateur depuis les en-têtes envoyés par la passerelle (gateway).
function requireUser(req, res, next) {
  const userId = req.headers['x-user-id'];
  const userEmail = req.headers['x-user-email'];
  const userRole = req.headers['x-user-role'];

  if (!userId || !userEmail) {
    return res.status(401).json({ error: 'Authentification requise' });
  }

  req.userId = userId;
  req.userEmail = userEmail;
  req.userRole = userRole || 'user';
  next();
}

// Réservé aux admins.
function requireAdmin(req, res, next) {
  if (req.userRole !== 'admin') {
    return res.status(403).json({ error: 'Accès admin requis' });
  }
  next();
}

// Réservé aux vendeurs.
function requireSeller(req, res, next) {
  if (req.userRole !== 'vendeur') {
    return res.status(403).json({ error: 'Accès vendeur requis' });
  }
  next();
}

module.exports = { requireUser, requireAdmin, requireSeller };

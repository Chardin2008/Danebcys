// Application Express Orders-service : panier, commandes et routes internes (port 3005)
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cartRoutes = require('./routes/cart.routes');
const ordersRoutes = require('./routes/orders.routes');
const internalRoutes = require('./routes/internal.routes');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());

// Récupère l'IP du client depuis les en-têtes proxy.
app.use((req, _res, next) => {
  req.clientIp = req.headers['x-client-ip'] || req.headers['x-forwarded-for'] || req.ip;
  next();
});

// Routes publiques du panier.
app.use('/api/v1/cart', cartRoutes);
// Routes publiques des commandes et paiements.
app.use('/api/v1/orders', ordersRoutes);
// Routes internes entre services (clé X-Service-Key).
app.use('/internal', internalRoutes);

// Vérifie que le service tourne (Docker, monitoring).
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'orders-service' });
});

// Renvoie les erreurs en JSON ; la stack en mode développement.
app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

module.exports = app;

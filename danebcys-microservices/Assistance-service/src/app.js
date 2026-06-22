// Application Express Assistance-service : chatbot, tickets et routes internes (port 3007)
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const assistanceRoutes = require('./routes/assistance.routes');
const adminRoutes = require('./routes/admin.routes');
const internalRoutes = require('./routes/internal.routes');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Récupère l'IP cliente depuis les en-têtes proxy
app.use((req, _res, next) => {
  req.clientIp = req.headers['x-client-ip'] || req.headers['x-forwarded-for'] || req.ip;
  next();
});

// Routes chatbot et tickets utilisateur
app.use('/api/v1/assistance', assistanceRoutes);
// Routes admin des tickets et logs
app.use('/api/v1/assistance/admin', adminRoutes);
// Routes inter-services protégées par X-Service-Key
app.use('/internal', internalRoutes);

// Healthcheck pour Docker et le monitoring
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'assistance-service' });
});

// Gestionnaire d'erreurs global
app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

module.exports = app;

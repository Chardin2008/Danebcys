// Routes internes inter-services /internal
const { Router } = require('express');
const { serviceAuth } = require('../middlewares/serviceAuth');
const logService = require('../services/log.service');

// Routes internes inter-services (/internal)
const router = Router();

router.use(serviceAuth);

// POST /internal/logs — enregistre un log d'audit
router.post('/logs', async (req, res, next) => {
  try {
    const log = await logService.createLog(req.body);
    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
});

// GET /internal/logs/user/:userId — logs d'un utilisateur
router.get('/logs/user/:userId', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const result = await logService.getUserLogs(req.params.userId, { page, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;

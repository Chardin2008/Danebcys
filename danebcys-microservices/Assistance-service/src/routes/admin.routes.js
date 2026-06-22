// Routes admin assistance
const { Router } = require('express');
const { authenticate } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/admin');
const ctrl = require('../controllers/admin.controller');

// Routes admin des tickets et logs
const router = Router();

router.use(authenticate);
router.use(requireRole(['admin', 'assistance']));

router.get('/tickets', ctrl.listAllTickets);
router.put('/tickets/:ticketId/status', ctrl.updateTicketStatus);

router.get('/logs', ctrl.listLogs);
router.post('/logs', ctrl.createLogEntry);

module.exports = router;

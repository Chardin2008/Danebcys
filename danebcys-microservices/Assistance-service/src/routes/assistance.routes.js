// Routes chatbot et tickets /api/v1/assistance
const { Router } = require('express');
const { authenticate } = require('../middlewares/auth');
const { assistanceLimiter } = require('../middlewares/rateLimiter');
const ctrl = require('../controllers/assistance.controller');

// Routes chatbot et tickets utilisateur
const router = Router();

router.use(assistanceLimiter);

router.get('/chat/start', ctrl.getChatStart);
router.post('/chat', ctrl.chat);

router.use(authenticate);

router.get('/tickets', ctrl.listMyTickets);
router.post('/tickets', ctrl.createTicket);
router.get('/tickets/:ticketId', ctrl.getTicket);

module.exports = router;

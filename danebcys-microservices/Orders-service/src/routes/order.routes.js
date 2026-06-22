// Routes commande unique /api/v1/orders/:id
const { Router } = require('express');
const { authenticate } = require('../middlewares/auth');
const { orderLimiter } = require('../middlewares/rateLimiter');
const orderController = require('../controllers/order.controller');

// Routes commandes avec token JWT et limite de débit.
const router = Router();

router.use(authenticate);
router.use(orderLimiter);

router.post('/', orderController.createOrder);
router.get('/', orderController.listOrders);
router.get('/:id', orderController.getOrder);
router.put('/:id/status', orderController.updateStatus);
router.post('/:id/return', orderController.requestReturn);
router.post('/:id/pay', orderController.simulatePayment);

module.exports = router;

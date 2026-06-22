// Routes internes inter-services /internal
const { Router } = require('express');
const { serviceAuth } = require('../middlewares/serviceAuth');
const orderService = require('../services/order.service');
const ordersCtrl = require('../controllers/orders.controller');

// Routes internes /internal (autres services avec X-Service-Key).
const router = Router();

router.use(serviceAuth);

router.get('/orders/top-products', ordersCtrl.getTopPaidProducts);
router.get('/orders/can-review', ordersCtrl.canReview);

// Liste les commandes d'un utilisateur (appel inter-service).
router.get('/orders/user/:userId', async (req, res, next) => {
  try {
    const orders = await orderService.getUserOrders(req.params.userId);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// Récupère une commande par id sans vérifier le propriétaire.
router.get('/orders/:id', async (req, res, next) => {
  try {
    const order = await orderService.getOrderInternal(req.params.id);
    if (!order) return res.status(404).json({ error: 'Commande non trouvée' });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

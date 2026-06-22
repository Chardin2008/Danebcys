// Routes panier /api/v1/cart
const { Router } = require('express');
const { requireUser } = require('../middlewares/requireUser');
const cartCtrl = require('../controllers/cart.controller');

// Routes du panier sous /api/v1/cart.
const router = Router();

router.use(requireUser);

router.get('/', cartCtrl.getCart);
router.post('/add', cartCtrl.addToCart);
router.put('/:itemId', cartCtrl.updateCartItem);
router.delete('/:itemId', cartCtrl.removeCartItem);

module.exports = router;

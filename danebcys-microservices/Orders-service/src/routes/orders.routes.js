// Routes commandes /api/v1/orders
const { Router } = require('express');
const { requireUser, requireAdmin, requireSeller } = require('../middlewares/requireUser');
const ordersCtrl = require('../controllers/orders.controller');

// Routes des commandes sous /api/v1/orders.
const router = Router();

router.use(requireUser);

router.post('/', ordersCtrl.createOrder);
router.get('/seller', requireSeller, ordersCtrl.listSellerOrders);
router.get('/', ordersCtrl.listOrders);
router.get('/admin/orders', requireAdmin, ordersCtrl.listAdminOrders);
router.get('/admin/returns', requireAdmin, ordersCtrl.listAdminReturns);
router.get('/admin/pending-payments', requireAdmin, ordersCtrl.getPendingPayments);
router.put('/:id/delivered', requireAdmin, ordersCtrl.markDelivered);
router.post('/:id/pay', ordersCtrl.submitPayment);
router.get('/:id/invoice', ordersCtrl.getInvoice);
router.get('/:id', ordersCtrl.getOrder);
router.put('/:id/seller/complete', requireSeller, ordersCtrl.completeSellerOrder);
router.put('/:id/payment/approve', requireAdmin, ordersCtrl.approvePayment);
router.put('/:id/payment/reject', requireAdmin, ordersCtrl.rejectPayment);
router.post('/:id/return', ordersCtrl.requestReturn);
router.get('/:id/return', ordersCtrl.getReturnRequest);
router.put('/:id/return/deposited', ordersCtrl.markReturnDeposited);
router.put('/:id/return/approve', requireAdmin, ordersCtrl.approveReturn);
router.put('/:id/return/reject', requireAdmin, ordersCtrl.rejectReturn);

module.exports = router;

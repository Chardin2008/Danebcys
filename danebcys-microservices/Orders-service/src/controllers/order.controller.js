// Contrôleurs HTTP : commande unique (détail, statut)
const orderService = require('../services/order.service');
const { BadRequestError } = require('../utils/errors');

// Crée une commande depuis le panier (route avec token JWT).
async function createOrder(req, res, next) {
  try {
    const { addressId, paymentMethod } = req.body;
    if (!paymentMethod) throw new BadRequestError('paymentMethod requis');

    const validMethods = ['card', 'paypal', 'mobile_money'];
    if (!validMethods.includes(paymentMethod)) {
      throw new BadRequestError(`Méthode de paiement invalide. Valides: ${validMethods.join(', ')}`);
    }

    const result = await orderService.createOrder(req.user.id, addressId, paymentMethod);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

// Liste les commandes de l'utilisateur connecté.
async function listOrders(req, res, next) {
  try {
    const { status, page, limit } = req.query;
    const result = await orderService.listOrders(req.user.id, { status, page, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// Détail d'une commande de l'utilisateur connecté.
async function getOrder(req, res, next) {
  try {
    const order = await orderService.getOrder(req.user.id, req.params.id);
    res.json({ order });
  } catch (err) {
    next(err);
  }
}

// Change le statut d'une commande (admin, vendeur ou annulation client).
async function updateStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!status) throw new BadRequestError('status requis');

    const order = await orderService.updateStatus(
      req.params.id, status, req.user.role
    );
    res.json({ order });
  } catch (err) {
    next(err);
  }
}

// Demande un retour pour une commande.
async function requestReturn(req, res, next) {
  try {
    const { reason } = req.body;
    const order = await orderService.requestReturn(req.user.id, req.params.id, reason);
    res.json({ order, message: 'Demande de retour enregistrée' });
  } catch (err) {
    next(err);
  }
}

// Simule un paiement réussi (tests et démo).
async function simulatePayment(req, res, next) {
  try {
    const order = await orderService.simulatePayment(req.user.id, req.params.id);
    res.json({ order, message: 'Paiement simulé avec succès' });
  } catch (err) {
    next(err);
  }
}

module.exports = { createOrder, listOrders, getOrder, updateStatus, requestReturn, simulatePayment };

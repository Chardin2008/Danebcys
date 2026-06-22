// Contrôleurs HTTP : liste et création de commandes
const { query, getClient } = require('../config/database');
const {
  generateInvoiceNumber,
  generateQRCodeData,
  sendInvoiceEmail
} = require('../services/invoiceService');
const notificationsClient = require('../services/notificationsClient');
const productsClient = require('../services/productsClient');

// Garde seulement les 4 derniers chiffres d'une carte.
function maskCardNumber(num) {
  const s = String(num || '').replace(/\s/g, '');
  return s.length >= 4 ? s.slice(-4) : '****';
}

// POST /api/v1/orders — crée une commande ; stock via products-service:3004.
async function createOrder(req, res, next) {
  try {
    const cartResult = await query(
      'SELECT id, product_id, product_title, price_at_add, quantity FROM cart_items WHERE user_id = $1',
      [req.userId]
    );

    if (cartResult.rows.length === 0) {
      return res.status(400).json({ error: 'Panier vide' });
    }

    const totalAmount = cartResult.rows.reduce(
      (sum, r) => sum + parseFloat(r.price_at_add) * r.quantity,
      0
    );

    const client = await getClient();
    try {
      await client.query('BEGIN');

      const orderResult = await client.query(
        `INSERT INTO orders (user_id, user_email, total_amount, status, payment_status)
         VALUES ($1, $2, $3, 'pending', 'pending') RETURNING id`,
        [req.userId, req.userEmail, totalAmount]
      );
      const orderId = orderResult.rows[0].id;

      for (const item of cartResult.rows) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, product_title, price_at_add, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [orderId, item.product_id, item.product_title, item.price_at_add, item.quantity]
        );
      }

      const stockUpdated = [];
      try {
        for (const item of cartResult.rows) {
          await productsClient.updateStock(item.product_id, -item.quantity);
          stockUpdated.push(item);
        }
      } catch (stockErr) {
        for (const item of stockUpdated) {
          try {
            await productsClient.updateStock(item.product_id, item.quantity);
          } catch (r) {
            console.error('[createOrder] Revert stock failed:', r.message);
          }
        }
        throw stockErr;
      }

      await client.query('DELETE FROM cart_items WHERE user_id = $1', [req.userId]);
      await client.query('COMMIT');

      res.status(201).json({ order: { id: orderId } });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders/seller — commandes du vendeur connecté.
async function listSellerOrders(req, res, next) {
  try {
    const orderService = require('../services/order.service');
    const { status, page, limit } = req.query;
    const result = await orderService.listSellerOrders(req.userId, { status, page, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders — commandes de l'utilisateur connecté.
async function listOrders(req, res, next) {
  try {
    const result = await query(
      `SELECT o.id, o.total_amount, o.status, o.payment_status, o.created_at,
              rr.status AS return_status
       FROM orders o
       LEFT JOIN return_requests rr ON rr.order_id = o.id
       WHERE o.user_id = $1
       ORDER BY o.created_at DESC`,
      [req.userId]
    );

    const orders = result.rows.map((r) => ({
      id: r.id,
      total_amount: parseFloat(r.total_amount),
      status: r.status,
      payment_status: r.payment_status,
      created_at: r.created_at,
      return_status: r.return_status || null
    }));

    res.json({ orders });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/orders/:id/pay — enregistre le paiement ; prévient les admins via communication-service:3006.
async function submitPayment(req, res, next) {
  try {
    const { id: orderId } = req.params;
    const { cardNumber, expiryMonth, expiryYear, cvv, holderName } = req.body;

    if (!cardNumber || !expiryMonth || !expiryYear || !cvv || !holderName) {
      return res.status(400).json({ error: 'Informations carte incomplètes' });
    }

    const orderResult = await query(
      'SELECT id, user_id, total_amount, payment_status FROM orders WHERE id = $1',
      [orderId]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }

    const order = orderResult.rows[0];
    if (order.user_id !== req.userId) {
      return res.status(403).json({ error: 'Accès refusé' });
    }

    if (order.payment_status !== 'pending') {
      return res.status(400).json({ error: 'Paiement déjà traité' });
    }

    const cardLast4 = maskCardNumber(cardNumber);

    await query(
      `INSERT INTO payments (order_id, status, card_last4, card_holder)
       VALUES ($1, 'pending_approval', $2, $3)
       ON CONFLICT (order_id) DO UPDATE SET
         status = 'pending_approval',
         card_last4 = EXCLUDED.card_last4,
         card_holder = EXCLUDED.card_holder,
         updated_at = NOW()`,
      [orderId, cardLast4, holderName]
    );

    await query(
      `UPDATE orders SET payment_status = 'pending_approval', updated_at = NOW() WHERE id = $1`,
      [orderId]
    );

    notificationsClient.notifyAdminsPaymentPending(orderId, order.total_amount).catch(() => {});

    res.json({ message: 'Paiement enregistré. En attente de validation.' });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders/admin/orders — toutes les commandes (admin).
async function listAdminOrders(req, res, next) {
  try {
    const { status } = req.query;
    let sql = `SELECT o.id, o.user_id, o.user_email, o.total_amount, o.status, o.payment_status, o.created_at
       FROM orders o
       WHERE 1=1`;
    const params = [];
    let idx = 1;
    if (status) {
      sql += ` AND o.status = $${idx}`;
      params.push(status);
      idx++;
    }
    sql += ` ORDER BY o.created_at DESC LIMIT 100`;
    const result = await query(sql, params);
    const orders = result.rows.map((r) => ({
      id: r.id,
      user_id: r.user_id,
      user_email: r.user_email || r.user_id,
      total_amount: parseFloat(r.total_amount),
      status: r.status,
      payment_status: r.payment_status,
      created_at: r.created_at
    }));
    res.json({ orders });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders/admin/pending-payments — paiements en attente de validation.
async function getPendingPayments(req, res, next) {
  try {
    const result = await query(
      `SELECT o.id AS order_id, o.user_id, o.user_email, o.total_amount, o.created_at, p.status
       FROM orders o
       JOIN payments p ON p.order_id = o.id
       WHERE p.status = 'pending_approval'
       ORDER BY o.created_at DESC`
    );

    const payments = result.rows.map((r) => ({
      orderId: r.order_id,
      userId: r.user_id,
      userEmail: r.user_email || r.user_id,
      totalAmount: parseFloat(r.total_amount),
      createdAt: r.created_at,
      status: r.status
    }));

    res.json({ payments });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/orders/:id/payment/approve — valide le paiement ; products:3004 et communication:3006.
async function approvePayment(req, res, next) {
  try {
    const { id: orderId } = req.params;

    const orderResult = await query(
      `SELECT o.id, o.user_id, o.user_email, o.total_amount
       FROM orders o
       JOIN payments p ON p.order_id = o.id
       WHERE o.id = $1 AND p.status = 'pending_approval'`,
      [orderId]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Paiement introuvable ou déjà traité' });
    }

    const order = orderResult.rows[0];
    const totalAmount = parseFloat(order.total_amount);
    const userEmail = order.user_email || order.user_id;

    const invoiceNumber = await generateInvoiceNumber();
    const qrDataUrl = await generateQRCodeData(
      invoiceNumber,
      totalAmount,
      new Date().toISOString()
    );

    await query(
      `UPDATE payments SET status = 'approved', invoice_number = $1, invoice_qr_data = $2, updated_at = NOW()
       WHERE order_id = $3`,
      [invoiceNumber, qrDataUrl, orderId]
    );

    await query(
      `UPDATE orders SET payment_status = 'paid', status = 'in_preparation', updated_at = NOW() WHERE id = $1`,
      [orderId]
    );

    try {
      await sendInvoiceEmail(userEmail, invoiceNumber, totalAmount, qrDataUrl);
    } catch (mailErr) {
      console.warn('[invoice] Envoi email échoué:', mailErr.message);
    }

    const itemsResult = await query('SELECT product_id FROM order_items WHERE order_id = $1', [orderId]);
    const sellerIds = [];
    for (const row of itemsResult.rows) {
      try {
        const product = await productsClient.fetchProduct(row.product_id);
        if (product?.sellerId) sellerIds.push(product.sellerId);
      } catch (_e) {
        // best-effort
      }
    }
    notificationsClient.notifySellersPaymentApproved(orderId, sellerIds).catch(() => {});

    notificationsClient
      .callNotifications(
        order.user_id,
        'order_payment_approved',
        `Votre paiement a été validé. Commande ${orderId} : en préparation par le vendeur.`
      )
      .catch(() => {});

    res.json({ message: 'Paiement validé. Facture envoyée.' });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/orders/:id/payment/reject — refuse le paiement ; prévient via communication-service:3006.
async function rejectPayment(req, res, next) {
  try {
    const { id: orderId } = req.params;

    const result = await query(
      `UPDATE payments SET status = 'rejected', updated_at = NOW()
       WHERE order_id = $1 AND status = 'pending_approval'
       RETURNING id`,
      [orderId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Paiement introuvable ou déjà traité' });
    }

    const orderRow = await query('SELECT user_id FROM orders WHERE id = $1', [orderId]);
    const buyerId = orderRow.rows[0]?.user_id;

    await query(
      `UPDATE orders SET payment_status = 'rejected', updated_at = NOW() WHERE id = $1`,
      [orderId]
    );

    if (buyerId) {
      notificationsClient
        .callNotifications(
          buyerId,
          'order_payment_rejected',
          `Le paiement de votre commande ${orderId} a été refusé par l'administrateur. Contactez le support si besoin.`
        )
        .catch(() => {});
    }

    res.json({ message: 'Paiement refusé.' });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/orders/:id/seller/complete — marque expédiée ; products:3004 et communication:3006.
async function completeSellerOrder(req, res, next) {
  try {
    const { id: orderId } = req.params;
    const orderService = require('../services/order.service');
    const productsClient = require('../services/productsClient');
    const productIds = await productsClient.getSellerProductIds(req.userId);
    if (productIds.length === 0) {
      return res.status(403).json({ error: 'Aucun produit vendeur' });
    }
    const orderResult = await query(
      'SELECT id, user_id, status FROM orders WHERE id = $1',
      [orderId]
    );
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }
    const order = orderResult.rows[0];
    const itemsResult = await query(
      'SELECT product_id FROM order_items WHERE order_id = $1',
      [orderId]
    );
    const hasSellerProducts = itemsResult.rows.some((r) => productIds.includes(r.product_id));
    if (!hasSellerProducts) {
      return res.status(403).json({ error: 'Cette commande ne contient pas vos produits' });
    }
    if (order.status !== 'in_preparation') {
      return res.status(400).json({ error: 'La commande doit être en préparation pour être terminée' });
    }
    await query(
      `UPDATE orders SET status = 'shipped', updated_at = NOW() WHERE id = $1`,
      [orderId]
    );
    notificationsClient.notifyAdminsOrderShipped(orderId).catch(() => {});
    res.json({ message: 'Commande marquée comme envoyée.' });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders/:id — détail d'une commande (propriétaire seulement).
async function getOrder(req, res, next) {
  try {
    const { id: orderId } = req.params;
    const orderService = require('../services/order.service');
    const order = await orderService.getOrderInternal(orderId);
    if (!order) return res.status(404).json({ error: 'Commande introuvable' });
    if (order.user_id !== req.userId) return res.status(403).json({ error: 'Accès refusé' });

    const rrResult = await query(
      'SELECT status FROM return_requests WHERE order_id = $1 LIMIT 1',
      [orderId]
    );
    const return_status = rrResult.rows[0]?.status || null;

    const items = (order.items || []).map((row) => ({
      productId: row.product_id,
      title: row.product_title,
      quantity: parseInt(row.quantity, 10),
      price: parseFloat(row.price_at_add || row.price_at_purchase),
      subtotal: parseFloat(row.price_at_add || row.price_at_purchase) * parseInt(row.quantity, 10)
    }));

    res.json({
      id: order.id,
      status: order.status,
      payment_status: order.payment_status,
      total_amount: parseFloat(order.total_amount),
      created_at: order.created_at,
      return_status,
      items
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders/:id/invoice — facture d'une commande payée.
async function getInvoice(req, res, next) {
  try {
    const { id: orderId } = req.params;

    const orderResult = await query(
      'SELECT id, user_id, total_amount, created_at FROM orders WHERE id = $1',
      [orderId]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }

    const order = orderResult.rows[0];
    if (order.user_id !== req.userId) {
      return res.status(403).json({ error: 'Accès refusé' });
    }

    const paymentResult = await query(
      'SELECT invoice_number, invoice_qr_data FROM payments WHERE order_id = $1 AND status = $2',
      [orderId, 'approved']
    );

    if (paymentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Facture non disponible. Le paiement n\'a pas encore été validé.' });
    }

    const itemsResult = await query(
      'SELECT product_title, price_at_add, quantity FROM order_items WHERE order_id = $1 ORDER BY created_at',
      [orderId]
    );

    const payment = paymentResult.rows[0];
    const items = itemsResult.rows.map((row) => ({
      title: row.product_title,
      price: parseFloat(row.price_at_add),
      quantity: parseInt(row.quantity, 10),
      subtotal: parseFloat(row.price_at_add) * parseInt(row.quantity, 10)
    }));

    res.json({
      invoiceNumber: payment.invoice_number,
      totalAmount: parseFloat(order.total_amount),
      qrDataUrl: payment.invoice_qr_data,
      createdAt: order.created_at,
      items
    });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/orders/:id/delivered — marque livrée (admin).
async function markDelivered(req, res, next) {
  try {
    const { id: orderId } = req.params;
    const orderResult = await query(
      'SELECT id, status FROM orders WHERE id = $1',
      [orderId]
    );
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }
    const order = orderResult.rows[0];
    if (order.status !== 'shipped') {
      return res.status(400).json({ error: 'Seules les commandes envoyées peuvent être marquées comme livrées' });
    }
    await query(
      `UPDATE orders SET status = 'delivered', updated_at = NOW() WHERE id = $1`,
      [orderId]
    );
    res.json({ message: 'Commande marquée comme livrée.' });
  } catch (err) {
    next(err);
  }
}

// GET /internal/orders/top-products — produits les plus vendus (autres services).
async function getTopPaidProducts(req, res, next) {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const result = await query(
      `SELECT oi.product_id, SUM(oi.quantity)::BIGINT AS quantity_sold
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.payment_status = 'paid'
       GROUP BY oi.product_id
       ORDER BY quantity_sold DESC
       LIMIT $1`,
      [limit]
    );

    const items = result.rows.map((row) => ({
      productId: row.product_id,
      quantitySold: Number(row.quantity_sold)
    }));

    res.json({ items });
  } catch (err) {
    next(err);
  }
}

// GET /internal/orders/can-review — l'utilisateur peut-il noter ce produit ?
async function canReview(req, res, next) {
  try {
    const { userId, productId } = req.query;
    if (!userId || !productId) {
      return res.status(400).json({ error: 'userId et productId requis' });
    }
    const orderService = require('../services/order.service');
    const canReview = await orderService.hasDeliveredOrderWithProduct(userId, productId);
    res.json({ canReview });
  } catch (err) {
    next(err);
  }
}

// Devine le code postal du point relais à partir du code postal client.
function deriveRelayPostalCode(postalCode) {
  if (!postalCode) return '31000';
  const pc = String(postalCode).trim();
  if (pc.length < 5) return '31000';
  const num = parseInt(pc.substring(0, 2), 10);
  if (num === 31) return '31100';
  if (num === 13) return '13000';
  return pc;
}

// POST /api/v1/orders/:id/return — demande de retour pour une commande livrée.
async function requestReturn(req, res, next) {
  try {
    const { id: orderId } = req.params;
    const { reason, postalCode } = req.body;

    if (!reason || String(reason).trim().length === 0) {
      return res.status(400).json({ error: 'Raison du retour requise' });
    }

    const orderResult = await query(
      'SELECT id, user_id, status FROM orders WHERE id = $1',
      [orderId]
    );
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }
    const order = orderResult.rows[0];
    if (order.user_id !== req.userId) {
      return res.status(403).json({ error: 'Accès refusé' });
    }
    if (order.status !== 'delivered') {
      return res.status(400).json({ error: 'Le retour n\'est possible que pour une commande livrée' });
    }

    const existingReturn = await query(
      'SELECT id FROM return_requests WHERE order_id = $1',
      [orderId]
    );
    if (existingReturn.rows.length > 0) {
      return res.status(400).json({ error: 'Une demande de retour existe déjà pour cette commande' });
    }

    const itemsResult = await query(
      'SELECT price_at_add, quantity FROM order_items WHERE order_id = $1',
      [orderId]
    );
    const refundAmount = itemsResult.rows.reduce(
      (sum, r) => sum + parseFloat(r.price_at_add) * r.quantity,
      0
    );
    const relayPostalCode = deriveRelayPostalCode(postalCode);
    const relayAddress = `14 Rue de Bonaberi, ${relayPostalCode}`;

    await query(
      `INSERT INTO return_requests (order_id, user_id, reason, refund_amount, status, relay_address, relay_postal_code)
       VALUES ($1, $2, $3, $4, 'return_pending_deposit', $5, $6)`,
      [orderId, req.userId, String(reason).trim(), refundAmount, relayAddress, relayPostalCode]
    );

    res.status(201).json({
      refundAmount: Math.round(refundAmount * 100) / 100,
      relayAddress
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders/:id/return — état de la demande de retour.
async function getReturnRequest(req, res, next) {
  try {
    const { id: orderId } = req.params;

    const orderResult = await query(
      'SELECT id, user_id FROM orders WHERE id = $1',
      [orderId]
    );
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }
    if (orderResult.rows[0].user_id !== req.userId) {
      return res.status(403).json({ error: 'Accès refusé' });
    }

    const rrResult = await query(
      'SELECT id, order_id, reason, refund_amount, status, relay_address, created_at, deposited_at, admin_validated_at FROM return_requests WHERE order_id = $1',
      [orderId]
    );
    if (rrResult.rows.length === 0) {
      return res.status(404).json({ error: 'Aucune demande de retour' });
    }

    const r = rrResult.rows[0];
    res.json({
      id: r.id,
      orderId: r.order_id,
      reason: r.reason,
      refundAmount: parseFloat(r.refund_amount),
      status: r.status,
      relayAddress: r.relay_address,
      createdAt: r.created_at,
      depositedAt: r.deposited_at,
      adminValidatedAt: r.admin_validated_at
    });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/orders/:id/return/deposited — le client a déposé le colis au relais.
async function markReturnDeposited(req, res, next) {
  try {
    const { id: orderId } = req.params;

    const rrResult = await query(
      `SELECT rr.id, rr.order_id, rr.status, o.user_id FROM return_requests rr
       JOIN orders o ON o.id = rr.order_id
       WHERE rr.order_id = $1`,
      [orderId]
    );
    if (rrResult.rows.length === 0) {
      return res.status(404).json({ error: 'Demande de retour introuvable' });
    }
    if (rrResult.rows[0].user_id !== req.userId) {
      return res.status(403).json({ error: 'Accès refusé' });
    }
    if (rrResult.rows[0].status !== 'return_pending_deposit') {
      return res.status(400).json({ error: 'Statut invalide pour cette action' });
    }

    await query(
      `UPDATE return_requests SET status = 'return_deposited', deposited_at = NOW() WHERE order_id = $1`,
      [orderId]
    );

    res.json({ message: 'Dépôt enregistré. En attente de validation admin.' });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/orders/:id/return/approve — valide le retour (admin).
async function approveReturn(req, res, next) {
  try {
    const { id: orderId } = req.params;

    const rrResult = await query(
      'SELECT id FROM return_requests WHERE order_id = $1 AND status = $2',
      [orderId, 'return_deposited']
    );
    if (rrResult.rows.length === 0) {
      return res.status(404).json({ error: 'Demande de retour introuvable ou pas encore déposée' });
    }

    await query(
      `UPDATE return_requests SET status = 'return_approved', admin_validated_at = NOW() WHERE order_id = $1`,
      [orderId]
    );
    await query(
      `UPDATE orders SET status = 'returned', updated_at = NOW() WHERE id = $1`,
      [orderId]
    );

    res.json({ message: 'Retour validé. Montant versé sur la carte du client dans 15 jours.' });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/orders/:id/return/reject — refuse le retour (admin).
async function rejectReturn(req, res, next) {
  try {
    const { id: orderId } = req.params;

    const rrResult = await query(
      'SELECT id FROM return_requests WHERE order_id = $1 AND status = $2',
      [orderId, 'return_deposited']
    );
    if (rrResult.rows.length === 0) {
      return res.status(404).json({ error: 'Demande de retour introuvable ou pas encore déposée' });
    }

    await query(
      `UPDATE return_requests SET status = 'return_rejected' WHERE order_id = $1`,
      [orderId]
    );

    res.json({ message: 'Retour refusé.' });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/orders/admin/returns — retours déposés en attente (admin).
async function listAdminReturns(req, res, next) {
  try {
    const result = await query(
      `SELECT rr.id, rr.order_id, rr.user_id, rr.reason, rr.refund_amount, rr.status, rr.relay_address, rr.created_at, rr.deposited_at, o.user_email
       FROM return_requests rr
       JOIN orders o ON o.id = rr.order_id
       WHERE rr.status = 'return_deposited'
       ORDER BY rr.deposited_at DESC`
    );

    const returns = result.rows.map((r) => ({
      id: r.id,
      orderId: r.order_id,
      userId: r.user_id,
      userEmail: r.user_email,
      reason: r.reason,
      refundAmount: parseFloat(r.refund_amount),
      status: r.status,
      relayAddress: r.relay_address,
      createdAt: r.created_at,
      depositedAt: r.deposited_at
    }));

    res.json({ returns });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createOrder,
  getOrder,
  listOrders,
  listSellerOrders,
  submitPayment,
  listAdminOrders,
  getPendingPayments,
  approvePayment,
  rejectPayment,
  completeSellerOrder,
  markDelivered,
  getInvoice,
  getTopPaidProducts,
  canReview,
  requestReturn,
  getReturnRequest,
  markReturnDeposited,
  approveReturn,
  rejectReturn,
  listAdminReturns
};

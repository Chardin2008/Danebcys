// Logique métier commandes : création, paiement, statuts et retours
const { query, getClient } = require('../config/database');
const { NotFoundError, BadRequestError, ForbiddenError } = require('../utils/errors');
const productsClient = require('./productsClient');
const cartService = require('./cart.service');

// Port gratuit à partir de 50 €.
const SHIPPING_FEE_THRESHOLD = 50;
// Frais de port si le panier est en dessous du seuil.
const SHIPPING_FEE = 4.99;

// Changements de statut autorisés pour une commande.
const ALLOWED_TRANSITIONS = {
  pending:    ['paid', 'cancelled'],
  paid:       ['shipped', 'cancelled'],
  shipped:    ['delivered', 'returned'],
  delivered:  ['returned'],
  returned:   [],
  cancelled:  []
};

// Crée une commande depuis le panier ; baisse le stock via products-service:3004.
async function createOrder(userId, addressId, paymentMethod) {
  const cart = await cartService.getCart(userId);
  if (cart.items.length === 0) throw new BadRequestError('Le panier est vide');

  if (!paymentMethod) throw new BadRequestError('Méthode de paiement requise');

  const shippingFee = cart.total >= SHIPPING_FEE_THRESHOLD ? 0 : SHIPPING_FEE;
  const totalAmount = Math.round((cart.total + shippingFee) * 100) / 100;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const orderResult = await client.query(
      `INSERT INTO orders (user_id, total_amount, address_id, currency, shipping_fee)
       VALUES ($1, $2, $3, 'EUR', $4)
       RETURNING *`,
      [userId, totalAmount, addressId || null, shippingFee]
    );
    const order = orderResult.rows[0];

    for (const item of cart.items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_title, quantity, price_at_purchase)
         VALUES ($1, $2, $3, $4, $5)`,
        [order.id, item.product_id, item.product_title, item.quantity, item.price_at_add]
      );
    }

    const paymentResult = await client.query(
      `INSERT INTO payments (user_id, order_id, amount, payment_method)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [userId, order.id, totalAmount, paymentMethod]
    );
    const payment = paymentResult.rows[0];

    await client.query(
      'UPDATE orders SET payment_id = $1 WHERE id = $2',
      [payment.id, order.id]
    );

    await client.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);

    await client.query('COMMIT');

    for (const item of cart.items) {
      try {
        await productsClient.updateStock(item.product_id, -item.quantity);
      } catch (err) {
        console.error(`[order] Stock update failed for product ${item.product_id}:`, err.message);
      }
    }

    order.payment_id = payment.id;
    return { order, payment };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Commandes du vendeur (paiement validé) ; ids produits via products-service:3004.
async function listSellerOrders(sellerId, filters = {}) {
  const productIds = await productsClient.getSellerProductIds(sellerId);
  if (productIds.length === 0) {
    return { orders: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } };
  }

  const { status, page = 1, limit = 20 } = filters;
  const offset = (Math.max(1, parseInt(page, 10)) - 1) * Math.min(100, Math.max(1, parseInt(limit, 10)));
  const actualLimit = Math.min(100, Math.max(1, parseInt(limit, 10)));

  // Le vendeur ne voit la commande qu'après validation du paiement par l'admin.
  let countSql = `SELECT COUNT(DISTINCT o.id) FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE oi.product_id = ANY($1::uuid[]) AND o.payment_status = 'paid'`;
  let dataSql = `SELECT DISTINCT o.* FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE oi.product_id = ANY($1::uuid[]) AND o.payment_status = 'paid'`;
  const params = [productIds];
  let idx = 2;

  if (status) {
    countSql += ` AND o.status = $${idx}`;
    dataSql += ` AND o.status = $${idx}`;
    params.push(status);
    idx++;
  }

  dataSql += ` ORDER BY o.created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`;
  params.push(actualLimit, offset);

  const [countResult, dataResult] = await Promise.all([
    query(countSql, params.slice(0, idx - 1)),
    query(dataSql, params)
  ]);

  const total = parseInt(countResult.rows[0].count, 10);
  const orders = dataResult.rows;

  const ordersWithItems = await Promise.all(
    orders.map(async (o) => {
      const itemsResult = await query(
        'SELECT * FROM order_items WHERE order_id = $1',
        [o.id]
      );
      const sellerItems = itemsResult.rows.filter((item) => productIds.includes(item.product_id));
      return { ...o, items: sellerItems };
    })
  );

  return {
    orders: ordersWithItems,
    pagination: {
      page: Math.max(1, parseInt(page, 10)),
      limit: actualLimit,
      total,
      pages: Math.ceil(total / actualLimit)
    }
  };
}

// Liste les commandes d'un acheteur avec pagination.
async function listOrders(userId, filters = {}) {
  const { status, page = 1, limit = 20 } = filters;
  const offset = (Math.max(1, parseInt(page, 10)) - 1) * Math.min(100, Math.max(1, parseInt(limit, 10)));
  const actualLimit = Math.min(100, Math.max(1, parseInt(limit, 10)));

  const conditions = ['user_id = $1'];
  const params = [userId];
  let idx = 2;

  if (status) {
    conditions.push(`status = $${idx}`);
    params.push(status);
    idx++;
  }

  const where = conditions.join(' AND ');

  const countResult = await query(
    `SELECT COUNT(*) FROM orders WHERE ${where}`, params
  );
  const total = parseInt(countResult.rows[0].count, 10);

  const result = await query(
    `SELECT * FROM orders WHERE ${where}
     ORDER BY created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    [...params, actualLimit, offset]
  );

  return {
    orders: result.rows,
    pagination: {
      page: Math.max(1, parseInt(page, 10)),
      limit: actualLimit,
      total,
      pages: Math.ceil(total / actualLimit)
    }
  };
}

// Détail d'une commande avec articles et paiement.
async function getOrder(userId, orderId) {
  const orderResult = await query(
    'SELECT * FROM orders WHERE id = $1 AND deleted = FALSE',
    [orderId]
  );

  if (orderResult.rows.length === 0) throw new NotFoundError('Commande non trouvée');

  const order = orderResult.rows[0];

  if (userId && order.user_id !== userId) {
    throw new ForbiddenError('Accès non autorisé à cette commande');
  }

  const itemsResult = await query(
    'SELECT * FROM order_items WHERE order_id = $1',
    [orderId]
  );

  const paymentResult = await query(
    'SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1',
    [orderId]
  );

  return {
    ...order,
    items: itemsResult.rows,
    payment: paymentResult.rows[0] || null
  };
}

// Change le statut d'une commande selon le rôle et les règles autorisées.
async function updateStatus(orderId, newStatus, userRole) {
  const orderResult = await query(
    'SELECT * FROM orders WHERE id = $1 AND deleted = FALSE',
    [orderId]
  );

  if (orderResult.rows.length === 0) throw new NotFoundError('Commande non trouvée');

  const order = orderResult.rows[0];
  const allowed = ALLOWED_TRANSITIONS[order.status] || [];

  if (!allowed.includes(newStatus)) {
    throw new BadRequestError(
      `Transition ${order.status} → ${newStatus} non autorisée. Transitions possibles: ${allowed.join(', ') || 'aucune'}`
    );
  }

  if (!['admin', 'seller'].includes(userRole) && newStatus !== 'cancelled') {
    throw new ForbiddenError('Seuls les admins et vendeurs peuvent changer le statut');
  }

  const updates = { status: newStatus };

  if (newStatus === 'shipped') updates.delivery_status = 'shipped';
  if (newStatus === 'delivered') updates.delivery_status = 'delivered';
  if (newStatus === 'returned') updates.delivery_status = 'returned';

  const result = await query(
    `UPDATE orders SET status = $1, delivery_status = COALESCE($2, delivery_status)
     WHERE id = $3
     RETURNING *`,
    [updates.status, updates.delivery_status || null, orderId]
  );

  return result.rows[0];
}

// Enregistre une demande de retour pour une commande livrée ou expédiée.
async function requestReturn(userId, orderId, reason) {
  if (!reason || reason.trim().length === 0) {
    throw new BadRequestError('Raison du retour requise');
  }

  const orderResult = await query(
    'SELECT * FROM orders WHERE id = $1 AND user_id = $2 AND deleted = FALSE',
    [orderId, userId]
  );

  if (orderResult.rows.length === 0) throw new NotFoundError('Commande non trouvée');

  const order = orderResult.rows[0];
  if (!['delivered', 'shipped'].includes(order.status)) {
    throw new BadRequestError('Le retour n\'est possible que pour une commande livrée ou expédiée');
  }

  const result = await query(
    `UPDATE orders SET status = 'returned', delivery_status = 'returned'
     WHERE id = $1
     RETURNING *`,
    [orderId]
  );

  return result.rows[0];
}

// Simule un paiement réussi (tests et démo).
async function simulatePayment(userId, orderId) {
  const orderResult = await query(
    'SELECT * FROM orders WHERE id = $1 AND user_id = $2 AND deleted = FALSE',
    [orderId, userId]
  );

  if (orderResult.rows.length === 0) throw new NotFoundError('Commande non trouvée');

  const order = orderResult.rows[0];
  if (order.status !== 'pending') {
    throw new BadRequestError('Le paiement n\'est possible que pour une commande en attente');
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const txRef = `SIM-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

    await client.query(
      `UPDATE payments SET status = 'success', transaction_reference = $1
       WHERE order_id = $2`,
      [txRef, orderId]
    );

    const result = await client.query(
      `UPDATE orders SET status = 'paid' WHERE id = $1 RETURNING *`,
      [orderId]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Toutes les commandes d'un utilisateur (route interne).
async function getUserOrders(userId) {
  const result = await query(
    `SELECT * FROM orders WHERE user_id = $1 AND deleted = FALSE
     ORDER BY created_at DESC`,
    [userId]
  );
  return result.rows;
}

// Récupère une commande par id sans vérifier le propriétaire (/internal).
async function getOrderInternal(orderId) {
  const orderResult = await query(
    'SELECT * FROM orders WHERE id = $1 AND deleted = FALSE',
    [orderId]
  );

  if (orderResult.rows.length === 0) return null;

  const itemsResult = await query(
    'SELECT * FROM order_items WHERE order_id = $1',
    [orderId]
  );

  const paymentResult = await query(
    'SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1',
    [orderId]
  );

  return {
    ...orderResult.rows[0],
    items: itemsResult.rows,
    payment: paymentResult.rows[0] || null
  };
}

// Vérifie si l'acheteur peut laisser un avis (commande livrée avec ce produit).
async function hasDeliveredOrderWithProduct(userId, productId) {
  const result = await query(
    `SELECT 1 FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.user_id = $1 AND oi.product_id = $2
       AND o.status = 'delivered'
     LIMIT 1`,
    [userId, productId]
  );
  return result.rows.length > 0;
}

module.exports = {
  createOrder, listOrders, listSellerOrders, getOrder, updateStatus,
  requestReturn, simulatePayment, getUserOrders, getOrderInternal,
  hasDeliveredOrderWithProduct
};

// Gestion du panier : ajout, modification, suppression (PostgreSQL)
const { query } = require('../config/database');
const { NotFoundError, BadRequestError } = require('../utils/errors');

// Ajoute un produit au panier ou augmente la quantité s'il y est déjà.
async function addToCart(userId, productId, quantity, price, title) {
  if (!quantity || quantity < 1) throw new BadRequestError('Quantité invalide');

  const existing = await query(
    'SELECT id, quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
    [userId, productId]
  );

  if (existing.rows.length > 0) {
    const newQty = existing.rows[0].quantity + quantity;
    const result = await query(
      `UPDATE cart_items SET quantity = $1, price_at_add = $2, product_title = $3
       WHERE id = $4
       RETURNING *`,
      [newQty, price, title, existing.rows[0].id]
    );
    return result.rows[0];
  }

  const result = await query(
    `INSERT INTO cart_items (user_id, product_id, quantity, price_at_add, product_title)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [userId, productId, quantity, price, title]
  );
  return result.rows[0];
}

// Retourne le panier d'un utilisateur avec le total.
async function getCart(userId) {
  const result = await query(
    `SELECT id, product_id, quantity, price_at_add, product_title, created_at, updated_at
     FROM cart_items
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );

  const items = result.rows;
  const total = items.reduce((sum, i) => sum + parseFloat(i.price_at_add) * i.quantity, 0);

  return { items, total: Math.round(total * 100) / 100, count: items.length };
}

// Change la quantité d'un article (par id article ou id produit).
async function updateCartItem(userId, itemId, quantity) {
  if (!quantity || quantity < 1) throw new BadRequestError('Quantité invalide');

  // D'abord par id d'article, sinon par id produit
  let result = await query(
    `UPDATE cart_items SET quantity = $1
     WHERE id = $2 AND user_id = $3
     RETURNING *`,
    [quantity, itemId, userId]
  );

  if (result.rows.length === 0) {
    result = await query(
      `UPDATE cart_items SET quantity = $1
       WHERE product_id = $2 AND user_id = $3
       RETURNING *`,
      [quantity, itemId, userId]
    );
  }

  if (result.rows.length === 0) throw new NotFoundError('Article non trouvé dans le panier');
  return result.rows[0];
}

// Retire un article du panier (par id article ou id produit).
async function removeCartItem(userId, itemId) {
  // D'abord par id d'article, sinon par id produit
  let result = await query(
    'DELETE FROM cart_items WHERE id = $1 AND user_id = $2 RETURNING id',
    [itemId, userId]
  );

  if (result.rows.length === 0) {
    result = await query(
      'DELETE FROM cart_items WHERE product_id = $1 AND user_id = $2 RETURNING id',
      [itemId, userId]
    );
  }

  if (result.rows.length === 0) throw new NotFoundError('Article non trouvé dans le panier');
  return { removed: true };
}

// Vide tout le panier d'un utilisateur.
async function clearCart(userId) {
  await query('DELETE FROM cart_items WHERE user_id = $1', [userId]);
}

module.exports = { addToCart, getCart, updateCartItem, removeCartItem, clearCart };

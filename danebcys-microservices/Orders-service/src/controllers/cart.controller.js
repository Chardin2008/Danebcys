// Contrôleurs HTTP : gestion du panier
const { query } = require('../config/database');
const { fetchProduct } = require('../services/productsClient');

// Prend la première image d'un produit renvoyé par products-service:3004.
function firstProductImage(product) {
  const imgs = product?.images;
  if (!Array.isArray(imgs) || imgs.length === 0) return '';
  const first = imgs[0];
  return typeof first === 'string' && first.trim() ? first.trim() : '';
}

// Ajoute stock et image à chaque ligne ; appelle products-service:3004 par article.
async function enrichItemsWithStock(rows) {
  return Promise.all(
    rows.map(async (r) => {
      let stock = null;
      let product_image = '';
      try {
        const p = await fetchProduct(r.product_id);
        stock = p?.stock ?? null;
        product_image = firstProductImage(p);
      } catch {
        // ignore
      }
      return {
        id: r.id,
        product_id: r.product_id,
        product_title: r.product_title,
        price_at_add: parseFloat(r.price_at_add),
        quantity: r.quantity,
        stock,
        product_image
      };
    })
  );
}

// GET /api/v1/cart — panier de l'utilisateur avec total.
async function getCart(req, res, next) {
  try {
    const result = await query(
      `SELECT id, product_id, product_title, price_at_add, quantity
       FROM cart_items WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.userId]
    );

    const items = await enrichItemsWithStock(result.rows);
    const total = items.reduce((sum, i) => sum + i.price_at_add * i.quantity, 0);
    res.json({ items, total });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/cart/add — ajoute un produit ; infos via products-service:3004.
async function addToCart(req, res, next) {
  try {
    const { productId, quantity = 1 } = req.body;
    if (!productId || quantity < 1) {
      return res.status(400).json({ error: 'productId et quantity requis' });
    }

    let product;
    try {
      product = await fetchProduct(productId);
    } catch {
      return res.status(404).json({ error: 'Produit introuvable' });
    }

    const price = parseFloat(product.price) || 0;
    const title = product.title || 'Produit';

    const existing = await query(
      'SELECT id, quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
      [req.userId, productId]
    );

    if (existing.rows.length > 0) {
      const newQty = existing.rows[0].quantity + quantity;
      await query(
        `UPDATE cart_items SET quantity = $1, product_title = $2, price_at_add = $3
         WHERE id = $4`,
        [newQty, title, price, existing.rows[0].id]
      );
    } else {
      await query(
        `INSERT INTO cart_items (user_id, product_id, product_title, price_at_add, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [req.userId, productId, title, price, quantity]
      );
    }

    const result = await query(
      `SELECT id, product_id, product_title, price_at_add, quantity
       FROM cart_items WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.userId]
    );

    const items = await enrichItemsWithStock(result.rows);
    const total = items.reduce((sum, i) => sum + i.price_at_add * i.quantity, 0);
    res.status(201).json({ items, total });
  } catch (err) {
    next(err);
  }
}

// PUT /api/v1/cart/:itemId — change la quantité d'un article.
async function updateCartItem(req, res, next) {
  try {
    const { itemId } = req.params;
    const { quantity } = req.body;

    if (quantity === undefined || quantity < 1) {
      return res.status(400).json({ error: 'quantity >= 1 requis' });
    }

    const result = await query(
      `UPDATE cart_items SET quantity = $1
       WHERE id = $2 AND user_id = $3
       RETURNING id, product_id, product_title, price_at_add, quantity`,
      [quantity, itemId, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Article introuvable' });
    }

    const result2 = await query(
      `SELECT id, product_id, product_title, price_at_add, quantity
       FROM cart_items WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.userId]
    );

    const items = await enrichItemsWithStock(result2.rows);
    const total = items.reduce((sum, i) => sum + i.price_at_add * i.quantity, 0);
    res.json({ items, total });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/v1/cart/:itemId — retire un article du panier.
async function removeCartItem(req, res, next) {
  try {
    const { itemId } = req.params;

    const result = await query(
      'DELETE FROM cart_items WHERE id = $1 AND user_id = $2 RETURNING id',
      [itemId, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Article introuvable' });
    }

    const result2 = await query(
      `SELECT id, product_id, product_title, price_at_add, quantity
       FROM cart_items WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.userId]
    );

    const items = await enrichItemsWithStock(result2.rows);
    const total = items.reduce((sum, i) => sum + i.price_at_add * i.quantity, 0);
    res.json({ items, total });
  } catch (err) {
    next(err);
  }
}

module.exports = { getCart, addToCart, updateCartItem, removeCartItem };

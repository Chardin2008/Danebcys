/**
 * Attribue les annonces au seller_id placeholder (seed) au compte Auth réel (email).
 * Indispensable en Docker : les utilisateurs sont dans la base auth_service, les produits dans danebcys.
 *
 * Usage :
 *   node scripts/assign-orphan-products-to-seller-email.js
 *
 * Variables (optionnelles, défauts pour stack locale / Docker publish) :
 *   PGHOST, PGPORT, PGUSER, PGPASSWORD
 *   AUTH_DATABASE   (défaut: auth_service)
 *   PRODUCTS_DATABASE (défaut: danebcys)
 *   SELLER_EMAIL    (défaut: vendeur-danebcys@gmail.com)
 *   PLACEHOLDER_SELLER_ID (défaut: 00000000-0000-4000-a000-000000000001)
 */
const path = require('path');
const { Client } = require(path.join(__dirname, '..', 'Products-service', 'node_modules', 'pg'));

const PLACEHOLDER =
  process.env.PLACEHOLDER_SELLER_ID || '00000000-0000-4000-a000-000000000001';
const SELLER_EMAIL = process.env.SELLER_EMAIL || 'vendeur-danebcys@gmail.com';
const AUTH_DB = process.env.AUTH_DATABASE || 'auth_service';
const PRODUCTS_DB = process.env.PRODUCTS_DATABASE || 'danebcys';

const pgConf = {
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || ''
};

async function findSellerUuid() {
  const client = new Client({ ...pgConf, database: AUTH_DB });
  try {
    await client.connect();
    const r = await client.query(
      `SELECT id::text FROM users WHERE LOWER(email) = LOWER($1) AND deleted = FALSE`,
      [SELLER_EMAIL]
    );
    if (r.rows.length) return r.rows[0].id;
  } catch (e) {
    if (e.code === '3D000') {
      console.warn(`[assign] Base "${AUTH_DB}" absente — essayez danebcys (dev sans Docker).`);
    } else {
      throw e;
    }
  } finally {
    await client.end().catch(() => {});
  }

  const fallback = new Client({ ...pgConf, database: PRODUCTS_DB });
  await fallback.connect();
  try {
    const r = await fallback.query(
      `SELECT id::text FROM users WHERE LOWER(email) = LOWER($1) AND deleted = FALSE`,
      [SELLER_EMAIL]
    );
    if (r.rows.length) return r.rows[0].id;
  } finally {
    await fallback.end();
  }

  throw new Error(`Aucun utilisateur actif pour l'email: ${SELLER_EMAIL}`);
}

async function main() {
  const sellerId = await findSellerUuid();
  console.log(`[assign] Vendeur ${SELLER_EMAIL} → seller_id=${sellerId}`);

  const client = new Client({ ...pgConf, database: PRODUCTS_DB });
  await client.connect();
  try {
    const r = await client.query(
      `UPDATE products
       SET seller_id = $1::uuid, updated_at = NOW()
       WHERE deleted = FALSE AND seller_id = $2::uuid
       RETURNING id`,
      [sellerId, PLACEHOLDER]
    );
    console.log(`[assign] Produits mis à jour: ${r.rowCount}`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error('[assign] Erreur:', e.message);
  process.exit(1);
});

/**
 * Supprime toutes les commandes, paiements, retours et articles du panier de la BD.
 * Utile pour retester le flux de commande depuis zéro.
 *
 * Note : Le stock des produits (dans Products-service) n'est PAS restauré.
 * Pour retester, mettez à jour manuellement le stock des produits si besoin.
 *
 * Exécuter depuis Orders-service :
 *   npm run reset-orders
 *   ou : node scripts/reset-orders.js
 *
 * Avec Docker :
 *   docker compose exec orders-service npm run reset-orders
 *
 * Variables d'environnement : PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD
 */
try {
  require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
} catch {
  /* dotenv optionnel */
}
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.PG_HOST || 'localhost',
  port: parseInt(process.env.PG_PORT, 10) || 5432,
  database: process.env.PG_DATABASE || 'danebcys',
  user: process.env.PG_USER || 'postgres',
  password: process.env.PG_PASSWORD || 'postgres'
});

async function run() {
  const client = await pool.connect();
  try {
    console.log('Suppression des données de commandes...');

    const delReturnRequests = await client.query('DELETE FROM return_requests');
    console.log('  return_requests:', delReturnRequests.rowCount, 'ligne(s)');

    const delPayments = await client.query('DELETE FROM payments');
    console.log('  payments:', delPayments.rowCount, 'ligne(s)');

    const delOrderItems = await client.query('DELETE FROM order_items');
    console.log('  order_items:', delOrderItems.rowCount, 'ligne(s)');

    const delOrders = await client.query('DELETE FROM orders');
    console.log('  orders:', delOrders.rowCount, 'ligne(s)');

    const delCartItems = await client.query('DELETE FROM cart_items');
    console.log('  cart_items:', delCartItems.rowCount, 'ligne(s)');

    console.log('Réinitialisation terminée.');
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((e) => {
  console.error('Erreur:', e.message);
  process.exit(1);
});

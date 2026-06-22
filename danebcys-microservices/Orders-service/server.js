// Point d'entrée Orders-service : PostgreSQL et écoute HTTP (port 3005)
require('dotenv').config();

const app = require('./src/app');
const { pool, initDB } = require('./src/config/database');
const env = require('./src/config/env');

async function start() {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    console.log('[Orders Service] PostgreSQL connecté');

    await initDB();

    app.listen(env.PORT, () => {
      console.log(`[Orders Service] Démarré sur le port ${env.PORT}`);
    });
  } catch (err) {
    console.error('[Orders Service] Erreur au démarrage:', err.message);
    process.exit(1);
  }
}

start();

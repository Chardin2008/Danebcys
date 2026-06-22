// Point d'entrée Assistance-service : MongoDB et écoute HTTP (port 3007)
require('dotenv').config();

const app = require('./src/app');
const { connectMongo, ensureIndexes } = require('./src/config/mongodb');
const env = require('./src/config/env');

async function start() {
  try {
    await connectMongo();
    await ensureIndexes();

    app.listen(env.PORT, () => {
      console.log(`[Assistance Service] Démarré sur le port ${env.PORT}`);
    });
  } catch (err) {
    console.error('[Assistance Service] Erreur au démarrage:', err.message);
    process.exit(1);
  }
}

start();

// Connexion PostgreSQL et initialisation du schéma commandes
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const env = require('./env');

// Connexions PostgreSQL partagées par tout le service.
const pool = new Pool({
  host: env.PG_HOST,
  port: env.PG_PORT,
  database: env.PG_DATABASE,
  user: env.PG_USER,
  password: env.PG_PASSWORD,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (err) => {
  console.error('[database] Erreur pool:', err.message);
});

// Lance une requête SQL sur PostgreSQL.
async function query(text, params) {
  const result = await pool.query(text, params);
  return result;
}

// Ouvre une connexion dédiée pour une transaction (BEGIN/COMMIT).
async function getClient() {
  return pool.connect();
}

// Crée les tables au démarrage à partir de init.sql.
async function initDB() {
  const sqlPath = path.join(__dirname, '..', '..', 'init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  await pool.query(sql);
  console.log('[database] Schema initialisé');
}

module.exports = { pool, query, getClient, initDB };

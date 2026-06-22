// Connexion MongoDB pour tickets et logs d'assistance
const { MongoClient } = require('mongodb');
const env = require('./env');

// Client MongoDB
let client;
// Instance de la base
let db;

// Connexion à MongoDB
async function connectMongo() {
  client = new MongoClient(env.MONGO_URI);
  await client.connect();
  db = client.db(env.MONGO_DB_NAME);
  console.log(`[MongoDB] Connecté à ${env.MONGO_DB_NAME}`);
  return db;
}

// Retourne la base (erreur si pas encore connecté)
function getDb() {
  if (!db) throw new Error('MongoDB non connecté');
  return db;
}

// Crée les index pour tickets, FAQ et admin_logs
async function ensureIndexes() {
  const database = getDb();

  const tickets = database.collection('tickets');
  await tickets.createIndex({ user_id: 1, status: 1 });
  await tickets.createIndex({ ticket_id: 1 }, { unique: true });
  await tickets.createIndex({ status: 1 });
  await tickets.createIndex({ created_at: -1 });

  const faq = database.collection('faq');
  await faq.createIndex({ question: 'text', answer: 'text', keywords: 'text' });

  const adminLogs = database.collection('admin_logs');
  await adminLogs.createIndex({ user_id: 1, timestamp: -1 });
  await adminLogs.createIndex({ service_name: 1 });

  console.log('[MongoDB] Index créés');
}

// Ferme la connexion MongoDB
async function closeMongo() {
  if (client) {
    await client.close();
    console.log('[MongoDB] Connexion fermée');
  }
}

module.exports = { connectMongo, getDb, ensureIndexes, closeMongo };

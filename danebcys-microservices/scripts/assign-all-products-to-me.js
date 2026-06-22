/**
 * Ce script permet d'attribuer tous les articles de la base de données (PostgreSQL & MongoDB)
 * à un seul et unique utilisateur en fournissant son adresse email.
 *
 * Utilisation depuis PowerShell (à la racine) :
 * node scripts/assign-all-products-to-me.js "votre.email@gmail.com"
 */

const path = require('path');
const { Client } = require(path.join(__dirname, '..', 'Products-service', 'node_modules', 'pg'));
const { MongoClient } = require(path.join(__dirname, '..', 'Search-service', 'node_modules', 'mongodb'));

const EMAIL = process.argv[2];

if (!EMAIL) {
  console.error(" Erreur: Vous devez fournir l'adresse email de votre compte.");
  console.log("Usage: node scripts/assign-all-products-to-me.js <votre_email>");
  process.exit(1);
}

const AUTH_DB = process.env.AUTH_DATABASE || 'danebcys';
const PRODUCTS_DB = process.env.PRODUCTS_DATABASE || 'danebcys';

const pgConf = {
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || '#Fareno12'
};

const MONGO_URI = 'mongodb://127.0.0.1:27017';
const MONGO_DBName = 'danebcys';

async function main() {
  console.log(`\nRecherche de l'utilisateur avec l'email: ${EMAIL}...`);
  let sellerId, sellerName;

  // ----------- 1. Trouver l'ID -----------
  const pgClient = new Client({ ...pgConf, database: AUTH_DB });
  try {
    await pgClient.connect();
    const r = await pgClient.query(
      `SELECT id::text FROM users WHERE LOWER(email) = LOWER($1)`,
      [EMAIL]
    );
    if (r.rows.length) {
      sellerId = r.rows[0].id;
      sellerName = EMAIL;
    } else {
        // Fallback sur la base produits locale si users y sont aussi
        const pgFallback = new Client({ ...pgConf, database: PRODUCTS_DB });
        await pgFallback.connect();
        const r2 = await pgFallback.query(
          `SELECT id::text FROM users WHERE LOWER(email) = LOWER($1)`,
          [EMAIL]
        );
        if (r2.rows.length) {
            sellerId = r2.rows[0].id;
            sellerName = EMAIL;
        }
        await pgFallback.end();
    }
  } catch (e) {
      console.error("Erreur PostgreSQL lors de la recherche du compte :", e.message);
  } finally {
      await pgClient.end().catch(() => {});
  }

  if (!sellerId) {
      console.error(`Impossible de trouver un compte avec l'email ${EMAIL} en base.`);
      process.exit(1);
  }

  console.log(`Compte trouvé ! ID: ${sellerId} | Nom: ${sellerName}`);

  // ----------- 2. Mise a jour PostgreSQL -----------
  console.log(`\nMise à jour de TOUS les produits dans PostgreSQL...`);
  const pgProdClient = new Client({ ...pgConf, database: PRODUCTS_DB });
  await pgProdClient.connect();
  try {
      // Pas de WHERE = tous les produits
      const r = await pgProdClient.query(`UPDATE products SET seller_id = $1::uuid, updated_at = NOW()`, [sellerId]);
      console.log(`Produits PostgreSQL modifiés : ${r.rowCount}`);
  } catch(e) {
      console.error(`Erreur PostgreSQL:`, e.message);
  } finally {
      await pgProdClient.end();
  }

  // ----------- 3. Mise a jour MongoDB (Search) -----------
  console.log(`\nMise à jour de TOUS les produits dans MongoDB...`);
  const mongoClient = new MongoClient(MONGO_URI);
  try {
    await mongoClient.connect();
    // Filtre {} = tous les documents
    const r = await mongoClient.db(MONGO_DBName).collection('products_index').updateMany(
      {}, 
      {
        $set: {
          seller_id: sellerId,
          seller_name: sellerName,
          updated_at: new Date(),
          indexed_at: new Date()
        }
      }
    );
    console.log(`Produits indexés trouvés dans Mongo : ${r.matchedCount}`);
    console.log(`Produits indexés modifiés dans Mongo : ${r.modifiedCount}`);
  } catch (e) {
    console.error(`Erreur MongoDB:`, e.message);
  } finally {
    await mongoClient.close();
  }

  console.log(`\nTerminé ! Absolument tous les produits de test vous appartiennent désormais !`);
}

main().catch(console.error);

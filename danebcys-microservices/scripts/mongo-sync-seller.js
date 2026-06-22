/**
 * Usage: node scripts/mongo-sync-seller.js <mongo_uri> <db_name> <old_seller_id> <new_seller_id> <seller_name>
 * Exemple Docker: node scripts/mongo-sync-seller.js mongodb://127.0.0.1:27017 danebcys 00000000-0000-4000-a000-000000000001 1c96b0bf-639b-4d8c-9aeb-2cb00e5e3a64 vendeur-danebcys
 */
const path = require('path');
const { MongoClient } = require(path.join(__dirname, '..', 'Search-service', 'node_modules', 'mongodb'));

const [, , uri, dbName, oldId, newId, sellerName] = process.argv;
if (!uri || !dbName || !oldId || !newId) {
  console.error(
    'Usage: node scripts/mongo-sync-seller.js <mongo_uri> <db_name> <old_seller_id> <new_seller_id> [seller_name]'
  );
  process.exit(1);
}

async function main() {
  const client = new MongoClient(uri);
  await client.connect();
  const r = await client.db(dbName).collection('products_index').updateMany(
    { seller_id: oldId },
    {
      $set: {
        seller_id: newId,
        seller_name: sellerName || 'vendeur-danebcys',
        updated_at: new Date(),
        indexed_at: new Date()
      }
    }
  );
  console.log('matched:', r.matchedCount, 'modified:', r.modifiedCount);
  await client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

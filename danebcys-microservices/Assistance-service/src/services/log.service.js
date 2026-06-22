// Journalisation des conversations et événements assistance
const { getDb } = require('../config/mongodb');
const { BadRequestError } = require('../utils/errors');

// Crée un log d'audit en base (collection admin_logs)
async function createLog({ user_id, action, details, ip, service_name }) {
  if (!action || !service_name) {
    throw new BadRequestError('action et service_name requis');
  }

  const db = getDb();
  const log = {
    user_id: user_id || null,
    action,
    details: details || '',
    ip: ip || '',
    service_name,
    timestamp: new Date()
  };

  await db.collection('admin_logs').insertOne(log);
  return log;
}

// Logs d'un utilisateur avec pagination
async function getUserLogs(userId, { page = 1, limit = 20 } = {}) {
  const db = getDb();
  const logs = db.collection('admin_logs');

  const filter = { user_id: userId };
  const total = await logs.countDocuments(filter);
  const items = await logs
    .find(filter)
    .sort({ timestamp: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    logs: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

// Liste les logs avec filtres optionnels
async function listLogs({ page = 1, limit = 20, service_name, user_id } = {}) {
  const db = getDb();
  const logs = db.collection('admin_logs');

  const filter = {};
  if (service_name) filter.service_name = service_name;
  if (user_id) filter.user_id = user_id;

  const total = await logs.countDocuments(filter);
  const items = await logs
    .find(filter)
    .sort({ timestamp: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    logs: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

module.exports = { createLog, getUserLogs, listLogs };

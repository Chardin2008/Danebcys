// Client HTTP vers Communication-service:3006
const http = require('http');
const https = require('https');
const env = require('../config/env');

// Crée une notification via communication-service:3006 POST /internal/notifications.
function callNotifications(userId, type, message) {
  return new Promise((resolve, reject) => {
    const baseUrl = env.NOTIFICATIONS_SERVICE_URL || 'http://localhost:3006';
    const url = new URL(baseUrl + '/internal/notifications');
    const transport = url.protocol === 'https:' ? https : http;

    const body = JSON.stringify({ userId, type, message });

    const opts = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'X-Service-Key': env.INTER_SERVICE_KEY || ''
      }
    };

    const req = transport.request(opts, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 400) {
          try {
            const parsed = JSON.parse(data);
            return reject(new Error(parsed.error || 'Notifications Service error'));
          } catch (_e) {
            return reject(new Error('Notifications Service error'));
          }
        }
        resolve({ created: true });
      });
    });

    req.on('error', (e) => reject(new Error(`Notifications: ${e.message}`)));
    req.setTimeout(20000, () => { req.destroy(); reject(new Error('Timeout')); });
    req.write(body);
    req.end();
  });
}

// Liste les admins via auth-service:3001 GET /internal/admins.
async function getAdminIds() {
  return new Promise((resolve, reject) => {
    const baseUrl = env.AUTH_SERVICE_URL || 'http://localhost:3001';
    const url = new URL(baseUrl + '/internal/admins');
    const transport = url.protocol === 'https:' ? https : http;

    const opts = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname,
      method: 'GET',
      headers: { 'X-Service-Key': env.INTER_SERVICE_KEY || '' }
    };

    const req = transport.request(opts, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) return reject(new Error(parsed.error || 'Auth Service error'));
          resolve(parsed.adminIds || []);
        } catch (_e) {
          reject(new Error('Réponse invalide Auth Service'));
        }
      });
    });

    req.on('error', (e) => reject(new Error(`Auth: ${e.message}`)));
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('Timeout')); });
    req.end();
  });
}

// Prévient les admins d'un paiement en attente (auth:3001 puis communication:3006).
async function notifyAdminsPaymentPending(orderId, totalAmount) {
  try {
    const adminIds = await getAdminIds();
    const message = `Un paiement est en attente de validation (commande ${orderId}, ${Number(totalAmount).toFixed(2)} €).`;
    for (const adminId of adminIds) {
      await callNotifications(adminId, 'payment_pending', message).catch((err) =>
        console.error('[notificationsClient] Échec envoi admin', adminId, err.message)
      );
    }
  } catch (err) {
    console.error('[notificationsClient] notifyAdminsPaymentPending:', err.message);
  }
}

// Prévient les admins qu'une commande a été expédiée (auth:3001 puis communication:3006).
async function notifyAdminsOrderShipped(orderId) {
  try {
    const adminIds = await getAdminIds();
    const message = `Commande ${orderId} expédiée — confirmez la livraison dans le dashboard admin.`;
    for (const adminId of adminIds) {
      await callNotifications(adminId, 'order_shipped', message).catch((err) =>
        console.error('[notificationsClient] Échec envoi admin', adminId, err.message)
      );
    }
  } catch (err) {
    console.error('[notificationsClient] notifyAdminsOrderShipped:', err.message);
  }
}

// Prévient les vendeurs que le paiement est validé (communication-service:3006).
async function notifySellersPaymentApproved(orderId, sellerIds) {
  const ids = [...new Set(sellerIds)].filter(Boolean);
  const message = `Paiement validé pour la commande ${orderId}. Préparez l'expédition.`;
  for (const sellerId of ids) {
    await callNotifications(sellerId, 'order_payment_approved_seller', message).catch((err) =>
      console.error('[notificationsClient] Échec envoi vendeur', sellerId, err.message)
    );
  }
}

module.exports = { callNotifications, notifyAdminsPaymentPending, notifyAdminsOrderShipped, notifySellersPaymentApproved };

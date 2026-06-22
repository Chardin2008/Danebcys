/* global document, fetch */
(function () {
  const BASE = '';
  const logEl = document.getElementById('log-output');

  function log(msg, cls = 'info') {
    const time = new Date().toLocaleTimeString();
    logEl.innerHTML += `<div class="log-entry"><span class="log-time">${time}</span> <span class="log-${cls}">${msg}</span></div>`;
    logEl.scrollTop = logEl.scrollHeight;
  }

  function getToken() {
    return document.getElementById('auth-token').value.trim();
  }

  function authHeaders() {
    const token = getToken();
    const h = { 'Content-Type': 'application/json' };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  }

  function serviceHeaders() {
    const key = document.getElementById('service-key').value.trim();
    return { 'Content-Type': 'application/json', 'X-Service-Key': key };
  }

  function show(boxId, jsonId, data) {
    const box = document.getElementById(boxId);
    const pre = document.getElementById(jsonId);
    box.style.display = 'block';
    pre.textContent = JSON.stringify(data, null, 2);
  }

  async function api(method, path, body, headers) {
    const opts = { method, headers: headers || authHeaders() };
    if (body && method !== 'GET') opts.body = JSON.stringify(body);
    const t0 = Date.now();
    const res = await fetch(BASE + path, opts);
    const ms = Date.now() - t0;
    const data = await res.json();
    const cls = res.ok ? 'ok' : 'err';
    log(`${method} ${path} → ${res.status} (${ms}ms)`, cls);
    return data;
  }

  // ─── Health check ──────────────────────────────────────────────────
  async function checkHealth() {
    try {
      const data = await api('GET', '/health', null, {});
      const el = document.getElementById('health-status');
      if (data.status === 'ok') {
        el.innerHTML = '<span class="status-dot ok"></span><span style="font-size:13px">Connecté</span>';
      } else {
        el.innerHTML = '<span class="status-dot err"></span><span style="font-size:13px">Erreur</span>';
      }
    } catch {
      document.getElementById('health-status').innerHTML =
        '<span class="status-dot err"></span><span style="font-size:13px">Hors ligne</span>';
    }
  }

  // ─── Cart ──────────────────────────────────────────────────────────
  document.getElementById('btn-cart-add').addEventListener('click', async () => {
    const productId = document.getElementById('cart-product-id').value.trim();
    const quantity = parseInt(document.getElementById('cart-quantity').value, 10) || 1;
    if (!productId) return log('Product ID requis', 'err');
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('POST', '/api/v1/cart/add', { productId, quantity });
    show('cart-add-result', 'cart-add-json', data);
  });

  document.getElementById('btn-cart-view').addEventListener('click', async () => {
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('GET', '/api/v1/cart');
    show('cart-view-result', 'cart-view-json', data);
  });

  document.getElementById('btn-cart-update').addEventListener('click', async () => {
    const itemId = document.getElementById('cart-update-id').value.trim();
    const quantity = parseInt(document.getElementById('cart-update-qty').value, 10);
    if (!itemId) return log('Item ID requis', 'err');
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('PUT', `/api/v1/cart/${itemId}`, { quantity });
    show('cart-update-result', 'cart-update-json', data);
  });

  document.getElementById('btn-cart-delete').addEventListener('click', async () => {
    const itemId = document.getElementById('cart-delete-id').value.trim();
    if (!itemId) return log('Item ID requis', 'err');
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('DELETE', `/api/v1/cart/${itemId}`);
    show('cart-delete-result', 'cart-delete-json', data);
  });

  // ─── Orders ────────────────────────────────────────────────────────
  document.getElementById('btn-order-create').addEventListener('click', async () => {
    if (!getToken()) return log('Token requis', 'err');
    const addressId = document.getElementById('order-address-id').value.trim() || undefined;
    const paymentMethod = document.getElementById('order-payment-method').value;
    const data = await api('POST', '/api/v1/orders', { addressId, paymentMethod });
    show('order-create-result', 'order-create-json', data);
  });

  document.getElementById('btn-order-list').addEventListener('click', async () => {
    if (!getToken()) return log('Token requis', 'err');
    const status = document.getElementById('order-filter-status').value;
    const page = document.getElementById('order-page').value;
    let qs = `?page=${page}`;
    if (status) qs += `&status=${status}`;
    const data = await api('GET', `/api/v1/orders${qs}`);
    show('order-list-result', 'order-list-json', data);
  });

  document.getElementById('btn-order-detail').addEventListener('click', async () => {
    const id = document.getElementById('order-detail-id').value.trim();
    if (!id) return log('Order ID requis', 'err');
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('GET', `/api/v1/orders/${id}`);
    show('order-detail-result', 'order-detail-json', data);
  });

  document.getElementById('btn-order-status').addEventListener('click', async () => {
    const id = document.getElementById('order-status-id').value.trim();
    const status = document.getElementById('order-new-status').value;
    if (!id) return log('Order ID requis', 'err');
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('PUT', `/api/v1/orders/${id}/status`, { status });
    show('order-status-result', 'order-status-json', data);
  });

  document.getElementById('btn-order-pay').addEventListener('click', async () => {
    const id = document.getElementById('order-pay-id').value.trim();
    if (!id) return log('Order ID requis', 'err');
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('POST', `/api/v1/orders/${id}/pay`);
    show('order-pay-result', 'order-pay-json', data);
  });

  document.getElementById('btn-order-return').addEventListener('click', async () => {
    const id = document.getElementById('order-return-id').value.trim();
    const reason = document.getElementById('order-return-reason').value.trim();
    if (!id) return log('Order ID requis', 'err');
    if (!reason) return log('Raison requise', 'err');
    if (!getToken()) return log('Token requis', 'err');
    const data = await api('POST', `/api/v1/orders/${id}/return`, { reason });
    show('order-return-result', 'order-return-json', data);
  });

  // ─── Internal ──────────────────────────────────────────────────────
  document.getElementById('btn-internal-user-orders').addEventListener('click', async () => {
    const userId = document.getElementById('internal-user-id').value.trim();
    if (!userId) return log('User ID requis', 'err');
    const data = await api('GET', `/internal/orders/user/${userId}`, null, serviceHeaders());
    show('internal-result', 'internal-json', data);
  });

  document.getElementById('btn-internal-order-detail').addEventListener('click', async () => {
    const orderId = document.getElementById('internal-order-id').value.trim();
    if (!orderId) return log('Order ID requis', 'err');
    const data = await api('GET', `/internal/orders/${orderId}`, null, serviceHeaders());
    show('internal-result', 'internal-json', data);
  });

  // ─── Init ──────────────────────────────────────────────────────────
  checkHealth();
  log('Orders Service — Interface de test chargée', 'info');
})();

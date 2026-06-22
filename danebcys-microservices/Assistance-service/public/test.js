const BASE = '';

function getToken() {
  return document.getElementById('tokenInput').value.trim();
}

function authHeaders() {
  const h = { 'Content-Type': 'application/json' };
  const t = getToken();
  if (t) h['Authorization'] = `Bearer ${t}`;
  return h;
}

async function api(method, path, body) {
  const opts = { method, headers: authHeaders() };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(BASE + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function statusBadge(status) {
  return `<span class="tstatus status-${status}">${status}</span>`;
}

function formatDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

// ── Bot Chat (style Telegram) ──

function appendBotMessage(msg, buttons) {
  const container = document.getElementById('chatMessages');
  container.innerHTML += `<div class="chat-msg bot">${escapeHtml(msg)}</div>`;
  renderButtons(buttons);
  container.scrollTop = container.scrollHeight;
}

function appendUserMessage(label) {
  const container = document.getElementById('chatMessages');
  container.innerHTML += `<div class="chat-msg user">${escapeHtml(label)}</div>`;
  container.scrollTop = container.scrollHeight;
}

function renderButtons(buttons) {
  const container = document.getElementById('chatButtons');
  if (!buttons || buttons.length === 0) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = buttons.map(b => {
    const safeId = String(b.id).replace(/'/g, "\\'");
    const safeLabel = String(b.label).replace(/'/g, "\\'");
    return `<button class="chat-btn" onclick="chatClick('${safeId}','${safeLabel}','${b.type}')">${escapeHtml(b.label)}</button>`;
  }).join('');
}

async function chatClick(id, label, type) {
  appendUserMessage(label);
  renderButtons([]);

  let body = {};
  if (type === 'category') body = { step: 'category', categoryId: id };
  else if (type === 'topic') body = { step: 'topic', topicId: id };
  else if (type === 'not_listed') body = { step: 'not_listed' };
  else if (type === 'satisfied') body = { step: 'satisfied', satisfied: true };
  else if (type === 'not_satisfied') body = { step: 'satisfied', satisfied: false };

  try {
    const res = await fetch('/api/v1/assistance/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erreur');
    appendBotMessage(data.message, data.buttons);
    if (data.suggestion === 'create_ticket') {
      document.getElementById('chatButtons').innerHTML += '<span style="font-size:0.75rem;color:#8b949e;width:100%;margin-top:6px;">→ Remplissez le formulaire ci-dessous</span>';
    }
  } catch (err) {
    appendBotMessage('Erreur : ' + err.message, []);
  }
}

async function initChat() {
  try {
    const res = await fetch('/api/v1/assistance/chat/start');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erreur');
    appendBotMessage(data.message, data.buttons);
  } catch (err) {
    document.getElementById('chatMessages').innerHTML = `<div class="chat-msg bot" style="color:#f85149;">${escapeHtml(err.message)}</div>`;
  }
}

initChat();

// ── Create Ticket ──

async function createTicket() {
  const result = document.getElementById('createTicketResult');
  try {
    const subject = document.getElementById('ticketSubject').value.trim();
    const message = document.getElementById('ticketMessage').value.trim();
    if (!subject || !message) { result.innerHTML = '<span class="error">Sujet et message requis</span>'; return; }

    const data = await api('POST', '/api/v1/assistance/tickets', { subject, message });
    result.innerHTML = `<span style="color:#3fb950;">Ticket créé : ${escapeHtml(data.ticket.ticket_id)}</span>`;
    document.getElementById('ticketSubject').value = '';
    document.getElementById('ticketMessage').value = '';
  } catch (err) {
    result.innerHTML = `<span class="error">${escapeHtml(err.message)}</span>`;
  }
}

// ── My Tickets ──

let myTicketsPage = 1;

async function loadMyTickets(page) {
  myTicketsPage = page || 1;
  const list = document.getElementById('myTicketsList');
  const pag = document.getElementById('myTicketsPagination');
  const status = document.getElementById('myTicketStatus').value;

  try {
    let url = `/api/v1/assistance/tickets?page=${myTicketsPage}&limit=10`;
    if (status) url += `&status=${status}`;
    const data = await api('GET', url);

    list.innerHTML = data.tickets.map(t =>
      `<li onclick="viewTicket('${t.ticket_id}')">
        <div><span class="tid">${t.ticket_id}</span> — ${escapeHtml(t.subject)}</div>
        ${statusBadge(t.status)}
      </li>`
    ).join('') || '<li style="color:#8b949e;">Aucun ticket</li>';

    const p = data.pagination;
    pag.innerHTML = '';
    if (p.pages > 1) {
      if (p.page > 1) pag.innerHTML += `<button class="btn btn-sm btn-secondary" onclick="loadMyTickets(${p.page-1})">←</button>`;
      pag.innerHTML += `<span style="color:#8b949e;line-height:28px;">${p.page}/${p.pages}</span>`;
      if (p.page < p.pages) pag.innerHTML += `<button class="btn btn-sm btn-secondary" onclick="loadMyTickets(${p.page+1})">→</button>`;
    }
  } catch (err) {
    list.innerHTML = `<li class="error">${escapeHtml(err.message)}</li>`;
  }
}

function viewTicket(ticketId) {
  document.getElementById('ticketIdInput').value = ticketId;
  loadTicketDetail();
}

// ── Ticket Detail ──

async function loadTicketDetail() {
  const ticketId = document.getElementById('ticketIdInput').value.trim();
  const info = document.getElementById('ticketDetailInfo');
  const msgs = document.getElementById('ticketMessages');

  if (!ticketId) { info.innerHTML = '<span class="error">Entrez un ID de ticket</span>'; return; }

  try {
    const data = await api('GET', `/api/v1/assistance/tickets/${ticketId}`);
    const t = data.ticket;
    info.innerHTML = `<strong>${t.ticket_id}</strong> — ${escapeHtml(t.subject)}\n` +
      `Statut: ${t.status} | Priorité: ${t.priority} | Créé: ${formatDate(t.created_at)}`;

    msgs.innerHTML = (t.messages || []).map(m => {
      const cls = m.sender === 'agent' ? 'agent' : m.sender === 'bot' ? 'bot' : 'user';
      return `<div class="msg ${cls}">
        <div class="meta">${m.sender} — ${formatDate(m.created_at)}</div>
        <div class="content">${escapeHtml(m.content)}</div>
      </div>`;
    }).join('');
  } catch (err) {
    info.innerHTML = `<span class="error">${escapeHtml(err.message)}</span>`;
    msgs.innerHTML = '';
  }
}

// ── Admin Tickets ──

let adminTicketsPage = 1;
let selectedAdminTicket = null;

async function loadAdminTickets(page) {
  adminTicketsPage = page || 1;
  const list = document.getElementById('adminTicketsList');
  const pag = document.getElementById('adminTicketsPagination');
  const status = document.getElementById('adminTicketStatus').value;
  const userId = document.getElementById('adminTicketUserId').value.trim();

  try {
    let url = `/api/v1/assistance/admin/tickets?page=${adminTicketsPage}&limit=10`;
    if (status) url += `&status=${status}`;
    if (userId) url += `&userId=${userId}`;
    const data = await api('GET', url);

    list.innerHTML = data.tickets.map(t =>
      `<li onclick="selectAdminTicket('${t.ticket_id}')">
        <div><span class="tid">${t.ticket_id}</span> — ${escapeHtml(t.subject)}</div>
        <div>${statusBadge(t.status)} <span style="color:#8b949e;font-size:0.75rem;">${t.priority}</span></div>
      </li>`
    ).join('') || '<li style="color:#8b949e;">Aucun ticket</li>';

    const p = data.pagination;
    pag.innerHTML = '';
    if (p.pages > 1) {
      if (p.page > 1) pag.innerHTML += `<button class="btn btn-sm btn-secondary" onclick="loadAdminTickets(${p.page-1})">←</button>`;
      pag.innerHTML += `<span style="color:#8b949e;line-height:28px;">${p.page}/${p.pages}</span>`;
      if (p.page < p.pages) pag.innerHTML += `<button class="btn btn-sm btn-secondary" onclick="loadAdminTickets(${p.page+1})">→</button>`;
    }
  } catch (err) {
    list.innerHTML = `<li class="error">${escapeHtml(err.message)}</li>`;
  }
}

function selectAdminTicket(ticketId) {
  selectedAdminTicket = ticketId;
  document.getElementById('actionTicketId').textContent = ticketId;
  document.getElementById('adminTicketActions').classList.remove('hidden');
}

async function adminUpdateStatus() {
  if (!selectedAdminTicket) return;
  try {
    const status = document.getElementById('adminStatusSelect').value;
    await api('PUT', `/api/v1/assistance/admin/tickets/${selectedAdminTicket}/status`, { status });
    loadAdminTickets(adminTicketsPage);
  } catch (err) {
    alert('Erreur: ' + err.message);
  }
}

// ── Admin Logs ──

let logsPage = 1;

async function loadLogs(page) {
  logsPage = page || 1;
  const body = document.getElementById('logsBody');
  const pag = document.getElementById('logsPagination');
  const service = document.getElementById('logServiceName').value.trim();
  const userId = document.getElementById('logUserId').value.trim();

  try {
    let url = `/api/v1/assistance/admin/logs?page=${logsPage}&limit=15`;
    if (service) url += `&service_name=${service}`;
    if (userId) url += `&user_id=${userId}`;
    const data = await api('GET', url);

    body.innerHTML = data.logs.map(l =>
      `<tr>
        <td>${formatDate(l.timestamp)}</td>
        <td>${escapeHtml(l.action)}</td>
        <td>${escapeHtml(l.details || '')}</td>
        <td>${escapeHtml(l.service_name)}</td>
        <td style="font-family:monospace;font-size:0.75rem;">${escapeHtml(l.user_id || '-')}</td>
      </tr>`
    ).join('') || '<tr><td colspan="5" style="color:#8b949e;">Aucun log</td></tr>';

    const p = data.pagination;
    pag.innerHTML = '';
    if (p.pages > 1) {
      if (p.page > 1) pag.innerHTML += `<button class="btn btn-sm btn-secondary" onclick="loadLogs(${p.page-1})">←</button>`;
      pag.innerHTML += `<span style="color:#8b949e;line-height:28px;">${p.page}/${p.pages}</span>`;
      if (p.page < p.pages) pag.innerHTML += `<button class="btn btn-sm btn-secondary" onclick="loadLogs(${p.page+1})">→</button>`;
    }
  } catch (err) {
    body.innerHTML = `<tr><td colspan="5" class="error">${escapeHtml(err.message)}</td></tr>`;
  }
}

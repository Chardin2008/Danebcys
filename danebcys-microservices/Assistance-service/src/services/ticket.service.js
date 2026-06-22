// Gestion des tickets : création, suivi et clôture
const { getDb } = require('../config/mongodb');
const { NotFoundError, ForbiddenError, BadRequestError } = require('../utils/errors');

// Génère un identifiant TICKET-XXXXXX
function generateTicketId() {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `TICKET-${num}`;
}

// Crée un ticket en base MongoDB
async function createTicket(userId, subject, message) {
  const db = getDb();
  const tickets = db.collection('tickets');

  if (!subject || !message) {
    throw new BadRequestError('Sujet et message requis');
  }

  let ticketId = generateTicketId();
  let attempts = 0;
  while (attempts < 10) {
    const exists = await tickets.findOne({ ticket_id: ticketId });
    if (!exists) break;
    ticketId = generateTicketId();
    attempts++;
  }

  const now = new Date();
  const ticket = {
    ticket_id: ticketId,
    user_id: userId,
    subject,
    status: 'open',
    priority: 'medium',
    messages: [
      {
        sender: 'user',
        sender_id: userId,
        content: message,
        created_at: now
      }
    ],
    assigned_to: null,
    deleted: false,
    created_at: now,
    updated_at: now
  };

  await tickets.insertOne(ticket);
  return ticket;
}

// Tickets d'un utilisateur avec pagination
async function listUserTickets(userId, { page = 1, limit = 20, status } = {}) {
  const db = getDb();
  const tickets = db.collection('tickets');

  const filter = { user_id: userId, deleted: false };
  if (status) filter.status = status;

  const total = await tickets.countDocuments(filter);
  const items = await tickets
    .find(filter)
    .sort({ created_at: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    tickets: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

// Récupère un ticket si l'utilisateur en est propriétaire
async function getTicket(userId, ticketId) {
  const db = getDb();
  const ticket = await db.collection('tickets').findOne({
    ticket_id: ticketId,
    deleted: false
  });

  if (!ticket) throw new NotFoundError('Ticket non trouvé');
  if (ticket.user_id !== userId) throw new ForbiddenError('Accès non autorisé à ce ticket');

  return ticket;
}

// Ajoute un message utilisateur à un ticket ouvert
async function addMessage(userId, ticketId, content) {
  if (!content) throw new BadRequestError('Contenu du message requis');

  const db = getDb();
  const tickets = db.collection('tickets');
  const ticket = await tickets.findOne({ ticket_id: ticketId, deleted: false });

  if (!ticket) throw new NotFoundError('Ticket non trouvé');
  if (ticket.user_id !== userId) throw new ForbiddenError('Accès non autorisé à ce ticket');
  if (ticket.status === 'closed') throw new BadRequestError('Ce ticket est fermé');

  const message = {
    sender: 'user',
    sender_id: userId,
    content,
    created_at: new Date()
  };

  await tickets.updateOne(
    { ticket_id: ticketId },
    { $push: { messages: message }, $set: { updated_at: new Date() } }
  );

  return message;
}

// Tous les tickets (vue admin) avec filtres
async function listAllTickets({ page = 1, limit = 20, status, userId } = {}) {
  const db = getDb();
  const tickets = db.collection('tickets');

  const filter = { deleted: false };
  if (status) filter.status = status;
  if (userId) filter.user_id = userId;

  const total = await tickets.countDocuments(filter);
  const items = await tickets
    .find(filter)
    .sort({ created_at: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    tickets: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

// Met à jour le statut d'un ticket
async function updateTicketStatus(ticketId, status) {
  const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
  if (!validStatuses.includes(status)) {
    throw new BadRequestError('Statut invalide (open, in_progress, resolved, closed)');
  }

  const db = getDb();
  const result = await db.collection('tickets').findOneAndUpdate(
    { ticket_id: ticketId, deleted: false },
    { $set: { status, updated_at: new Date() } },
    { returnDocument: 'after' }
  );

  if (!result) throw new NotFoundError('Ticket non trouvé');
  return result;
}

// Assigne un ticket à un agent
async function assignTicket(ticketId, assignedTo) {
  if (!assignedTo) throw new BadRequestError('assignedTo requis');

  const db = getDb();
  const result = await db.collection('tickets').findOneAndUpdate(
    { ticket_id: ticketId, deleted: false },
    { $set: { assigned_to: assignedTo, status: 'in_progress', updated_at: new Date() } },
    { returnDocument: 'after' }
  );

  if (!result) throw new NotFoundError('Ticket non trouvé');
  return result;
}

// Réponse agent sur un ticket
async function adminReply(adminId, ticketId, content) {
  if (!content) throw new BadRequestError('Contenu du message requis');

  const db = getDb();
  const tickets = db.collection('tickets');
  const ticket = await tickets.findOne({ ticket_id: ticketId, deleted: false });

  if (!ticket) throw new NotFoundError('Ticket non trouvé');

  const message = {
    sender: 'agent',
    sender_id: adminId,
    content,
    created_at: new Date()
  };

  await tickets.updateOne(
    { ticket_id: ticketId },
    {
      $push: { messages: message },
      $set: { status: 'in_progress', updated_at: new Date() }
    }
  );

  return message;
}

module.exports = {
  createTicket,
  listUserTickets,
  getTicket,
  addMessage,
  listAllTickets,
  updateTicketStatus,
  assignTicket,
  adminReply
};

// Contrôleurs HTTP : chatbot et création de tickets
const botService = require('../services/bot.service');
const ticketService = require('../services/ticket.service');
const mailService = require('../services/mail.service');

// GET /chat/start — message d'accueil et boutons du chatbot
async function getChatStart(req, res, next) {
  try {
    const start = botService.getStart();
    res.json(start);
  } catch (err) {
    next(err);
  }
}

// POST /chat — avance dans le flux du chatbot
async function chat(req, res, next) {
  try {
    const { step, categoryId, topicId, satisfied } = req.body;
    const response = botService.chatWithBot({ step, categoryId, topicId, satisfied });
    res.json(response);
  } catch (err) {
    next(err);
  }
}

// GET /tickets — tickets de l'utilisateur connecté
async function listMyTickets(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const { status } = req.query;

    const result = await ticketService.listUserTickets(req.user.id, { page, limit, status });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// POST /tickets — crée un ticket et envoie un email à l'assistance
async function createTicket(req, res, next) {
  try {
    const { subject, message } = req.body;
    const ticket = await ticketService.createTicket(req.user.id, subject, message);
    mailService.sendTicketToAssistance({
      userEmail: req.user.email,
      subject,
      message,
      ticketId: ticket.ticket_id
    }).catch(err => console.error('[createTicket] Email:', err.message));
    res.status(201).json({ ticket });
  } catch (err) {
    next(err);
  }
}

// GET /tickets/:ticketId — détail d'un ticket (propriétaire uniquement)
async function getTicket(req, res, next) {
  try {
    const ticket = await ticketService.getTicket(req.user.id, req.params.ticketId);
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
}

// Ajoute un message à un ticket (non exposé dans les routes)
async function addMessage(req, res, next) {
  try {
    const { content } = req.body;
    const message = await ticketService.addMessage(req.user.id, req.params.ticketId, content);
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}

module.exports = { getChatStart, chat, listMyTickets, createTicket, getTicket };

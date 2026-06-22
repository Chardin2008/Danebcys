// Contrôleurs HTTP admin : gestion des tickets
const ticketService = require('../services/ticket.service');
const logService = require('../services/log.service');

// GET /admin/tickets — liste tous les tickets
async function listAllTickets(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const { status, userId } = req.query;

    const result = await ticketService.listAllTickets({ page, limit, status, userId });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// PUT /admin/tickets/:ticketId/status — change le statut d'un ticket
async function updateTicketStatus(req, res, next) {
  try {
    const { status } = req.body;
    const ticket = await ticketService.updateTicketStatus(req.params.ticketId, status);

    await logService.createLog({
      user_id: req.user.id,
      action: 'update_ticket_status',
      details: `Ticket ${req.params.ticketId} → ${status}`,
      ip: req.clientIp || req.ip,
      service_name: 'assistance-service'
    });

    res.json({ ticket });
  } catch (err) {
    next(err);
  }
}

// GET /admin/logs — liste les logs d'audit
async function listLogs(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const { service_name, user_id } = req.query;

    const result = await logService.listLogs({ page, limit, service_name, user_id });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// POST /admin/logs — crée une entrée de log manuellement
async function createLogEntry(req, res, next) {
  try {
    const log = await logService.createLog(req.body);
    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listAllTickets,
  updateTicketStatus,
  listLogs,
  createLogEntry
};

// Envoi d'emails pour les tickets d'assistance
const nodemailer = require('nodemailer');
const env = require('../config/env');

// Transporteur email (créé à la première utilisation)
let transporter = null;

// Retourne le transporteur Gmail ou null si non configuré
function getTransporter() {
  if (!transporter && env.EMAIL_USER && env.EMAIL_PASS) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: env.EMAIL_USER,
        pass: env.EMAIL_PASS
      }
    });
  }
  return transporter;
}

// Envoie un email à l'équipe assistance pour un nouveau ticket
async function sendTicketToAssistance(opts) {
  const { userEmail, subject, message, ticketId } = opts;
  const to = env.ASSISTANCE_EMAIL || 'angoularaphael05@gmail.com';
  const transport = getTransporter();

  if (!transport) {
    console.warn('[mail] Nodemailer non configuré (EMAIL_USER/EMAIL_PASS manquants)');
    return;
  }

  const mailOptions = {
    from: `"DANEBCYS Support" <${env.EMAIL_USER}>`,
    to,
    subject: `[Ticket ${ticketId}] ${subject}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px;">
        <h2 style="color: #333;">Nouveau ticket d'assistance</h2>
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #eee;"><strong>Ticket</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #eee;">${ticketId}</td></tr>
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #eee;"><strong>Email utilisateur</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #eee;">${userEmail || '—'}</td></tr>
          <tr><td style="padding: 8px 0; border-bottom: 1px solid #eee;"><strong>Sujet</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #eee;">${subject || '—'}</td></tr>
        </table>
        <h3 style="margin-top: 24px;">Message</h3>
        <div style="background: #f4f4f4; padding: 16px; border-radius: 8px; white-space: pre-wrap;">${(message || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
      </div>
    `
  };

  try {
    await transport.sendMail(mailOptions);
    console.log(`[mail] Ticket ${ticketId} envoyé à ${to}`);
  } catch (err) {
    console.error('[mail] Erreur envoi ticket:', err.message);
  }
}

module.exports = { sendTicketToAssistance };

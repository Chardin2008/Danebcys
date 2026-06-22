// Génération de factures PDF et envoi par email
const QRCode = require('qrcode');
const nodemailer = require('nodemailer');
const env = require('../config/env');

// Génère un numéro de facture du type FAC-ANNÉE-XXXXX.
async function generateInvoiceNumber() {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 99999)
    .toString()
    .padStart(5, '0');
  return `FAC-${year}-${random}`;
}

// Crée un QR code avec le numéro, le montant et la date de facture.
async function generateQRCodeData(invoiceNumber, amount, date) {
  const data = JSON.stringify({
    invoice: invoiceNumber,
    amount: String(amount),
    date: date
  });
  return QRCode.toDataURL(data, { width: 200, margin: 2 });
}

// Envoie la facture par email Gmail (nodemailer).
async function sendInvoiceEmail(userEmail, invoiceNumber, totalAmount, qrDataUrl) {
  if (!env.EMAIL_USER || !env.EMAIL_PASS) {
    console.warn('[invoice] Email non configuré, facture non envoyée');
    return;
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: env.EMAIL_USER,
      pass: env.EMAIL_PASS
    }
  });

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Facture ${invoiceNumber}</title></head>
<body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h1 style="color: #232f3e;">DANEBCYS Market</h1>
  <h2>Facture ${invoiceNumber}</h2>
  <p>Merci pour votre achat.</p>
  <p><strong>Montant total :</strong> ${Number(totalAmount).toFixed(2)} €</p>
  <p><strong>Date :</strong> ${new Date().toLocaleDateString('fr-FR')}</p>
  <div style="margin: 24px 0;">
    <p><strong>Code QR de la facture :</strong></p>
    <img src="${qrDataUrl}" alt="QR Facture" style="width: 200px; height: 200px;" />
  </div>
  <p style="color: #666; font-size: 12px;">Ceci est un email automatique. Merci de ne pas y répondre.</p>
</body>
</html>`;

  await transporter.sendMail({
    from: env.EMAIL_USER,
    to: userEmail,
    subject: `Facture ${invoiceNumber} - DANEBCYS Market`,
    html
  });
}

module.exports = {
  generateInvoiceNumber,
  generateQRCodeData,
  sendInvoiceEmail
};

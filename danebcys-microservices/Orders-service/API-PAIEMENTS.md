# API Paiements - Spécification pour le flux de validation admin

Le frontend attend les endpoints suivants. Le service Orders les implémente (voir src/).

## 1. POST /api/v1/orders
Crée une commande à partir du panier. Existant.
- Body: `{ paymentMethod: 'card' }`
- Response: `{ order: { id: string } }`

## 2. POST /api/v1/orders/:id/pay
Soumet le paiement par carte. Le paiement passe en statut `pending_approval`.
- Body: `{ paymentMethod: 'card', cardNumber, expiryMonth, expiryYear, cvv, holderName }`
- Response: `{ message: string }`
- Stocker les infos carte de manière sécurisée (chiffrées, masquées). Ne jamais logger le CVV.

## 3. GET /api/v1/orders/admin/pending-payments
Liste des paiements en attente de validation. **Réservé admin** (vérifier X-User-Role === 'admin').
- Response: `{ payments: [{ orderId, userId, userEmail, totalAmount, createdAt, status }] }`

## 4. PUT /api/v1/orders/:id/payment/approve
Valide le paiement. **Réservé admin**.
- Actions: passer le statut à `paid`, générer la facture (numéro, QR code), envoyer la facture par email au client.
- Response: `{ message: string }`

## 5. PUT /api/v1/orders/:id/payment/reject
Refuse le paiement. **Réservé admin**.
- Actions: passer le statut à `rejected`, notifier le client.
- Response: `{ message: string }`

## Facture et email
À l'approbation:
- Générer un numéro de facture unique (ex: FAC-2025-00001)
- Générer un QR code contenant: numéro facture, montant, date
- Envoyer un email au client avec la facture en pièce jointe (PDF) ou en corps de mail (HTML) avec le QR code

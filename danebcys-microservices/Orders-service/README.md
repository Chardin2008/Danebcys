# Orders Service

Service commandes, panier et paiements pour DANEBCYS.

## Démarrage

```bash
npm install
npm run db:init   # Initialise le schéma PostgreSQL
npm run dev       # Port 3005
```

## Variables d'environnement

- `PORT` (défaut: 3005)
- `PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD`
- `PRODUCTS_SERVICE_URL` (défaut: http://localhost:3004)
- `INTER_SERVICE_KEY` (optionnel, pour appels inter-services)
- `EMAIL_USER`, `EMAIL_PASS` (Gmail, pour envoi factures)

## Flux paiement

1. Client crée une commande (POST /orders) depuis le panier
2. Client soumet le paiement carte (POST /orders/:id/pay) → statut `pending_approval`
3. Admin valide ou refuse dans le dashboard
4. Si validé : facture générée (numéro + QR), email envoyé au client

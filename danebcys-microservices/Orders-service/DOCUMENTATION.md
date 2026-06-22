# Orders-service

## Rôle
Panier, commandes, paiements simulés, retours, et routes internes de consultation commandes.

## Port et santé
- Port par défaut: `3005`
- Healthcheck: `GET /health`

## Variables d'environnement (canoniques)
- `PORT`, `NODE_ENV`
- `PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD`
- `PRODUCTS_SERVICE_URL`, `INTER_SERVICE_KEY`
- `EMAIL_USER`, `EMAIL_PASS`

## Routes API (auth requise via entrée Auth-service)
### `/api/v1/cart`
- `POST /add`
- `GET /`
- `PUT /:itemId`
- `DELETE /:itemId`

### `/api/v1/orders`
- `POST /`
- `GET /`
- `POST /:id/pay`
- `GET /admin/pending-payments`
- `PUT /:id/payment/approve`
- `PUT /:id/payment/reject`

## Routes internes (`/internal`, protégées X-Service-Key)
- `GET /orders/user/:userId`
- `GET /orders/:id`
- `GET /orders/top-products`

## Dépendances
- PostgreSQL
- `Auth-service`
- `Products-service`

## Démarrage
- Local: `npm run dev`
- Docker: via `docker compose --env-file .env.docker up --build`

## Secrets & configuration
- **Fichier source** : `Orders-service/.env` (non versionné par Git).
- **Copie locale de référence** : `Secrets-Danebcys/Orders-service/.env`, synchronisée depuis la racine du monorepo avec `.\scripts\sync-secrets-danebcys.ps1` (PowerShell).
- Ne jamais committer les valeurs sensibles.

# Orders Service — Documentation technique

> Microservice de gestion des commandes pour **DANEBCYS**.  
> Panier, commandes, paiement soumis à validation admin, facture QR/email.  
> Base : `/api/v1/cart`, `/api/v1/orders`

---

## Table des matières

1. [Vue d'ensemble](#1-vue-densemble)
2. [Architecture du projet](#2-architecture-du-projet)
3. [Schéma PostgreSQL](#3-schéma-postgresql)
4. [Transitions de statut](#4-transitions-de-statut)
5. [Frais de livraison](#5-frais-de-livraison)
6. [Panier](#6-panier)
7. [Endpoints API](#7-endpoints-api)
8. [Routes internes](#8-routes-internes)
9. [Variables d'environnement](#9-variables-denvironnement)
10. [Installation et lancement](#10-installation-et-lancement)

---

## 1. Vue d'ensemble

| Fonctionnalité | Technologie |
|----------------|-------------|
| Panier | Add, list, update, remove (product_id requis) |
| Commandes | Create, list, detail, status, return, pay |
| Paiement | Simulation (pending → paid) |
| Frais livraison | Gratuit ≥50€, sinon 4.99€ |
| Authentification | Bearer token via Auth-service |
| Rate limiting | In-memory, user ID |

**Port** : 3005  
**Base de données** : PostgreSQL (base partagée `danebcys`)

---

## 2. Architecture du projet

```
Orders-service/
├── src/
│   ├── config/
│   │   ├── database.js
│   │   └── env.js
│   ├── controllers/
│   │   ├── cart.controller.js
│   │   └── order.controller.js
│   ├── middlewares/
│   │   ├── auth.js
│   │   ├── rateLimiter.js
│   │   └── serviceAuth.js
│   ├── routes/
│   │   ├── cart.routes.js       # /api/v1/cart
│   │   ├── order.routes.js     # /api/v1/orders
│   │   └── internal.routes.js  # /internal
│   ├── services/
│   │   ├── authClient.js
│   │   ├── productsClient.js
│   │   ├── cart.service.js
│   │   └── order.service.js
│   ├── utils/
│   │   └── errors.js
│   └── app.js
├── public/
├── init.sql
├── server.js
├── .env
└── package.json
```

---

## 3. Schéma PostgreSQL

| Table | Description |
|-------|-------------|
| cart_items | Panier (user_id, product_id, quantity, price_at_add, product_title) |
| orders | Commandes (status, payment_status, total_amount, user_email) |
| order_items | Lignes de commande (order_id, product_id, quantity, price_at_add) |
| payments | Paiements (order_id, status, card_last4, card_holder, invoice_number, invoice_qr_data) |

---

## 4. Workflow paiement

1. Client crée une commande (`POST /api/v1/orders`)
2. Client soumet sa carte (`POST /api/v1/orders/:id/pay`) -> `pending_approval`
3. Admin traite la file:
   - `PUT /api/v1/orders/:id/payment/approve` -> `paid` + facture (`invoice_number`, QR) + email
   - `PUT /api/v1/orders/:id/payment/reject` -> `rejected`
4. Admin peut lister les paiements en attente via `GET /api/v1/orders/admin/pending-payments`

### Vos paiements (section compte utilisateur)

| Donnée | Endpoint | Description |
|--------|----------|-------------|
| Liste paiements/commandes | `GET /api/v1/orders` | Commandes avec `payment_status` |
| Détail commande + payment | `GET /internal/orders/:id` | order + items + payment (card_last4, card_holder, invoice) |
| Méthodes de paiement stockées | — | Non implémenté ; carte saisie à chaque paiement |

---

## 5. Panier et création commande

- **Ajout panier** : `POST /cart/add` avec `{ productId, quantity }`
- **Validation produit** : appel inter-service à Products-service pour prix/titre
- **Création commande** : migration des lignes panier vers `order_items` puis vidage panier

---

## 6. Endpoints API

### Panier — `/api/v1/cart` (auth requise)

| Méthode | Route | Description |
|---------|-------|-------------|
| POST | /add | Ajouter au panier (productId, quantity) |
| GET | / | Voir le panier |
| PUT | /:itemId | Modifier quantité (itemId = cart_item id ou product_id) |
| DELETE | /:itemId | Retirer du panier |

### Commandes — `/api/v1/orders` (auth requise)

| Méthode | Route | Description |
|---------|-------|-------------|
| POST | / | Créer commande depuis le panier |
| GET | / | Liste commandes utilisateur |
| POST | /:id/pay | Soumettre paiement carte (pending_approval) |
| GET | /admin/pending-payments | Liste paiements en attente (admin) |
| PUT | /:id/payment/approve | Valider paiement (admin) |
| PUT | /:id/payment/reject | Refuser paiement (admin) |

---

## 7. Routes internes

Protégées par `X-Service-Key`.

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | /internal/orders/user/:userId | Commandes d'un utilisateur |
| GET | /internal/orders/:id | Détail commande |
| GET | /internal/orders/top-products | Agrégation ventes payées par produit |

---

## 8. Variables d'environnement

| Variable | Description | Défaut |
|----------|-------------|--------|
| PORT | Port du serveur | 3005 |
| NODE_ENV | Environnement | development |
| PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD | PostgreSQL | — |
| PRODUCTS_SERVICE_URL | URL Products-service | http://localhost:3004 |
| INTER_SERVICE_KEY | Clé inter-services | — |
| EMAIL_USER | Email expéditeur facture | — |
| EMAIL_PASS | Mot de passe applicatif SMTP | — |

---

## 9. Installation et lancement

```bash
cd Orders-service
npm install
npm start
```

Nécessite : Products-service (3004), PostgreSQL.

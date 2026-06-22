# Assistance-service

## Rôle
Support utilisateur: chatbot JSON (sans IA externe), tickets, journalisation admin, réponses email.

## Mise à jour 2026-03 (entrée API)
- Accès client recommandé via `Auth-service` (`/api/v1/assistance/*`).
- Les routes admin restent protégées par le rôle utilisateur propagé par Auth-service.

## Port et santé
- Port par défaut: `3007`
- Healthcheck: `GET /health`

## Variables d'environnement (canoniques)
- `PORT`, `NODE_ENV`
- `MONGO_URI`, `MONGO_DB_NAME`
- `AUTH_SERVICE_URL`, `INTER_SERVICE_KEY`
- `EMAIL_USER`, `EMAIL_PASS`, `ASSISTANCE_EMAIL`
- `GEMINI_API_KEY` (optionnel, non requis pour le chatbot JSON actuel)
- `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`

## Routes publiques (`/api/v1/assistance`)
- `GET /chat/start`
- `POST /chat`
- `GET /tickets`
- `POST /tickets`
- `GET /tickets/:ticketId`

## Routes admin (`/api/v1/assistance/admin`)
- `GET /tickets`
- `PUT /tickets/:ticketId/status`
- `GET /logs`
- `POST /logs`

## Routes internes (`/internal`, protégées X-Service-Key)
- `POST /logs`
- `GET /logs/user/:userId`

## Dépendances
- MongoDB
- `Auth-service`
- SMTP mail (`EMAIL_USER` / `EMAIL_PASS`)

## Démarrage
- Local: `npm run dev`
- Docker: via `docker compose --env-file .env.docker up --build`

## Secrets & configuration
- **Fichier source** : `Assistance-service/.env` (non versionné par Git).
- **Copie locale de référence** : `Secrets-Danebcys/Assistance-service/.env`, synchronisée depuis la racine du monorepo avec `.\scripts\sync-secrets-danebcys.ps1` (PowerShell).
- Ne jamais committer les valeurs sensibles.

# Assistance Service — Documentation technique

> Microservice d'assistance pour **DANEBCYS**.  
> Chatbot basé sur JSON (flux boutons type Telegram), tickets support, réponses par email (Nodemailer).  
> Pas de priorité sur les tickets (tous traités de la même façon).

---

## Table des matières

1. [Vue d'ensemble](#1-vue-densemble)
2. [Architecture du projet](#2-architecture-du-projet)
3. [Chatbot](#3-chatbot)
4. [Tickets](#4-tickets)
5. [Schéma MongoDB](#5-schéma-mongodb)
6. [Endpoints API](#6-endpoints-api)
7. [Routes internes](#7-routes-internes)
8. [Variables d'environnement](#8-variables-denvironnement)
9. [Installation et lancement](#9-installation-et-lancement)

---

## 1. Vue d'ensemble

| Fonctionnalité | Technologie |
|----------------|-------------|
| Chatbot | Flux boutons (catégories → sujets → Oui/Non), fichier JSON |
| Tickets | Création, liste, détail |
| Réponses | Par email uniquement (Nodemailer → angoularaphael05@gmail.com) |
| Admin | Liste tickets, changement statut, logs |
| Authentification | Bearer token via Auth-service |
| Rate limiting | In-memory, user ID |

**Port** : 3007  
**Base de données** : MongoDB (collections `tickets`, `admin_logs`)

---

## 2. Architecture du projet

```
Assistance-service/
├── src/
│   ├── config/
│   │   ├── env.js
│   │   └── mongodb.js
│   ├── controllers/
│   │   ├── assistance.controller.js
│   │   └── admin.controller.js
│   ├── middlewares/
│   │   ├── auth.js
│   │   ├── admin.js
│   │   ├── rateLimiter.js
│   │   └── serviceAuth.js
│   ├── routes/
│   │   ├── assistance.routes.js   # /api/v1/assistance
│   │   ├── admin.routes.js       # /api/v1/assistance/admin
│   │   └── internal.routes.js    # /internal
│   ├── services/
│   │   ├── authClient.js
│   │   ├── bot.service.js
│   │   ├── ticket.service.js
│   │   └── log.service.js
│   ├── utils/
│   │   └── errors.js
│   └── app.js
├── data/
│   └── chatbot-topics.json       # Sujets du chatbot
├── public/
├── server.js
├── .env
└── package.json
```

---

## 3. Chatbot

Le chatbot utilise un fichier `chatbot-topics.json` avec structure :

```json
{
  "greeting": "...",
  "notListedLabel": "Mon problème n'est pas répertorié",
  "categories": [
    {
      "id": "...",
      "label": "...",
      "message": "...",
      "topics": [
        { "id": "...", "label": "...", "answer": "..." }
      ]
    }
  ]
}
```

**Flux type Telegram** :
1. Catégorie → Sujet → Réponse prédéfinie
2. Si « Mon problème n'est pas répertorié » ou si l'utilisateur n'est pas satisfait → redirection vers formulaire ticket
3. Pas d'API externe (Gemini/DeepSeek) : réponses statiques du JSON

---

## 4. Tickets

- **Création** : Utilisateur crée un ticket avec sujet et message
- **Réponses** : Par email uniquement (pas de réponse in-app par agent). L'email est envoyé à l'adresse assistance (angoularaphael05@gmail.com) avec les infos du formulaire + email de l'utilisateur inscrit
- **Admin** : Peut changer le statut (open, in_progress, resolved, closed)
- **Pas de priorité** : Tous les tickets sont traités de la même façon
- **Pas de réponse/assigner** : Les réponses se font par mail, pas d'assignation d'agent

---

## 5. Schéma MongoDB

### Collection `tickets`

| Champ | Type | Description |
|-------|------|-------------|
| ticket_id | String | Identifiant unique (TICKET-XXXXXX) |
| user_id | String | UUID utilisateur |
| subject | String | Sujet |
| status | String | open, in_progress, resolved, closed |
| messages | Array | Messages (sender, content, created_at) |
| deleted | Boolean | Soft delete |
| created_at, updated_at | Date | Horodatage |

### Collection `admin_logs`

| Champ | Type | Description |
|-------|------|-------------|
| user_id | String | UUID admin |
| action | String | Action effectuée |
| details | String | Détails |
| service_name | String | Nom du service |
| timestamp | Date | Horodatage |

---

## 6. Endpoints API

### Chatbot — `/api/v1/assistance/chat` (sans auth)

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | /start | Démarrer chat (greeting, categories) |
| POST | / | Répondre (step, categoryId, topicId, satisfied) |

### Tickets utilisateur — `/api/v1/assistance/tickets` (auth requise)

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | / | Mes tickets |
| POST | / | Créer un ticket |
| GET | /:ticketId | Détail d'un ticket |

### Admin — `/api/v1/assistance/admin` (auth + admin)

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | /tickets | Tous les tickets |
| PUT | /tickets/:ticketId/status | Changer le statut |
| GET | /logs | Logs admin |
| POST | /logs | Créer un log |

---

## 7. Routes internes

Protégées par `X-Service-Key`.

| Méthode | Route | Description |
|---------|-------|-------------|
| POST | /internal/logs | Créer un log depuis un autre service |
| GET | /internal/logs/user/:userId | Logs d'un utilisateur |

---

## 8. Variables d'environnement

| Variable | Description | Défaut |
|----------|-------------|--------|
| PORT | Port du serveur | 3007 |
| NODE_ENV | Environnement | development |
| MONGO_URI | URI MongoDB | — |
| MONGO_DB_NAME | Nom de la base | danebcys |
| AUTH_SERVICE_URL | URL Auth-service | http://localhost:3001 |
| INTER_SERVICE_KEY | Clé inter-services | — |
| GMAIL_USER, GMAIL_APP_PASSWORD | Nodemailer Gmail (expéditeur) | — |
| ASSISTANCE_EMAIL | Adresse de réception des tickets | angoularaphael05@gmail.com |
| RATE_LIMIT_WINDOW_MS | Fenêtre rate limit | 900000 |
| RATE_LIMIT_MAX_REQUESTS | Max requêtes par fenêtre | 100 |

---

## 9. Installation et lancement

```bash
cd Assistance-service
npm install
npm start
```

Nécessite : Auth-service (3001), MongoDB.

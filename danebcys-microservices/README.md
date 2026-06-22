# DANEBCYS — Plateforme marketplace

> Architecture microservices simplifiée pour une plateforme de vente en ligne.

---

## Architecture (8 services applicatifs)

| Service | Port | Rôle | Bases |
|---------|------|------|-------|
| **Auth-service** | 3001 | Gateway + identité (JWT, PoW, pepper externe) | PostgreSQL |
| **Users-service** | 3002 | Profil, adresses, **favoris**, **abonnements** | PostgreSQL + MongoDB |
| **Products-service** | 3004 | Catalogue, catégories, avis, **recherche** | PostgreSQL + MongoDB |
| **Orders-service** | 3005 | Panier, commandes, paiement | PostgreSQL |
| **Communication-service** | 3006 | **Messages + notifications + WebSocket** | MongoDB |
| **Assistance-service** | 3007 | Chatbot, tickets support | MongoDB |
| **pepper-primary** | 3098 | Pepper crypto externe (hash mots de passe) | — |

**Entrée API unique (client web/mobile) :** `http://localhost:3001/api/v1`

Le frontend Angular et toute app cliente passent **uniquement** par Auth-service. Les fusions récentes (favoris, abonnements, recherche, notifications) sont **transparentes** côté client : les chemins `/api/v1/favorites`, `/subscriptions`, `/search`, `/notifications` restent identiques.

### Services fusionnés (historique)

| Ancien service | Fusionné dans |
|----------------|---------------|
| Favorites-service (3009) | Users-service |
| Subscriptions-service (3008) | Users-service |
| Search-service (3003) | Products-service |
| Notifications-service (3010) | Communication-service |
| Messaging-service | Communication-service (renommé) |
| pepper-service (3099) | pepper-primary (3098) — double pepper retiré |

---

## Démarrage rapide

### Prérequis

- **Docker Desktop** (recommandé) — ou Node.js 18+ + PostgreSQL 16 + MongoDB 7 en local
- **Node.js 18+** pour le frontend Angular

### 1. Backend (Docker — recommandé)

```powershell
# À la racine du repo (A:\projet-annu)

# Copier les secrets Docker (une seule fois)
copy .env.docker.example .env.docker
# Éditer .env.docker : JWT_*, INTER_SERVICE_KEY, peppers, email…

# Lancer tout le backend (Postgres, Mongo, 8 services)
docker compose --env-file .env.docker up --build
```

Attendre que tous les healthchecks passent (1–3 min au premier build). Vérifier :

```powershell
curl http://localhost:3001/health
curl http://localhost:3002/health
curl http://localhost:3004/health
curl http://localhost:3006/health
```

Arrêter : `Ctrl+C` puis `docker compose down` (ajouter `-v` pour effacer les volumes).

### 2. Frontend Angular

Dans un **second terminal** (le backend doit déjà tourner) :

```powershell
cd frontend
npm install
npm start
# ou : ng serve
```

Ouvrir **http://localhost:4200**

L’API est configurée dans `frontend/src/app/core/api.constants.ts` :

```typescript
export const API_BASE_URL = 'http://localhost:3001/api/v1';
```

### 3. Backend sans Docker (développement avancé)

Chaque service a son `.env` local (non versionné). Ordre de démarrage :

1. PostgreSQL (`localhost:5432`, base `danebcys`) + MongoDB (`localhost:27017`)
2. `pepper-primary` (3098)
3. `Auth-service` (3001)
4. `Users-service` (3002), `Products-service` (3004), `Orders-service` (3005)
5. `Communication-service` (3006), `Assistance-service` (3007)

Dans chaque dossier :

```powershell
npm install
npm run dev
```

Vérifier les `.env` : `node scripts/audit-env.js` (audit automatique).

---

## Scripts utiles

| Commande | Description |
|----------|-------------|
| `node scripts/audit-env.js` | Vérifie que tous les `.env` locaux et `.env.docker` sont complets |
| `node scripts/audit-frontend.js` | Vérifie la cohérence routes frontend ↔ gateway |
| `node scripts/test-pepper-config.js` | Vérifie la config Docker du pepper unique |
| `.\scripts\sync-secrets-danebcys.ps1` | Sauvegarde les `.env` vers `Secrets-Danebcys/` |

Tests unitaires par service :

```powershell
cd pepper-primary && npm test
cd Communication-service && npm test
cd Users-service && npm test
cd Products-service && npm test
```

---

## Documentation

- **[documentation.md](./documentation.md)** — Documentation technique globale
- **[doc-tech.md](./doc-tech.md)** — Variante / export doc technique
- **[cahier-d-api.md](./cahier-d-api.md)** — Inventaire des routes REST
- **[docs/MCD-DANEBCYS.md](./docs/MCD-DANEBCYS.md)** — MCD (SQL + MongoDB)
- **[frontend/README.md](./frontend/README.md)** — Client Angular

### Mise à jour 2026-06 — Simplification architecture

- **12 → 8 services** : fusion Favorites, Subscriptions, Search, Notifications dans leurs domaines respectifs
- **Communication-service** : messages + notifications + WebSocket unifié (`/ws`) — dépôt [`communication-interne`](https://github.com/angoularaphael/communication-interne)
- **Double pepper retiré** : un seul microservice `pepper-primary`

### Dépôts Git (un repo par microservice)

| Dossier local | Dépôt GitHub |
|---------------|--------------|
| Hub (racine) | [danebcys-microservices](https://github.com/angoularaphael/danebcys-microservices) |
| **Communication-service** | [**communication-interne**](https://github.com/angoularaphael/communication-interne) |
| Auth-service | [danebcys-auth-service](https://github.com/angoularaphael/danebcys-auth-service) |
| Users-service, Products-service, Orders-service, Assistance-service, pepper-primary, frontend | voir `Secrets-Danebcys/README.md` |

```mermaid
flowchart LR
  FE[Frontend :4200] --> AUTH[Auth :3001]
  AUTH --> USERS[Users :3002]
  AUTH --> PROD[Products :3004]
  AUTH --> ORD[Orders :3005]
  AUTH --> COMM[Communication :3006]
  AUTH --> ASSIST[Assistance :3007]
  AUTH --> PEP[pepper-primary :3098]
  COMM --> MONGO[(MongoDB)]
  FE -. WebSocket .-> COMM
```

---

## Stack

- **Runtime** : Node.js
- **Bases** : PostgreSQL (Auth, Users adresses, Products, Orders), MongoDB (favoris, abonnements, index recherche, messages, notifications, assistance)
- **Auth** : JWT maison, scrypt, pepper externe, Proof of Work
- **Frontend** : Angular 21

---

## Secrets

Les `.env` ne sont pas versionnés. Copies de travail : dossier **`Secrets-Danebcys/`** (voir [`Secrets-Danebcys/README.md`](./Secrets-Danebcys/README.md)).

```powershell
.\scripts\sync-secrets-danebcys.ps1
```

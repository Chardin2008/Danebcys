# Cahier d’API — Plateforme DANEBCYS

Documentation des API REST exposées par les microservices.

**Version :** 1.2 (mise à jour 2026-06)

---

## Entrée API côté client (recommandé)

Pour les applications web et mobiles, utiliser **une seule base URL** :

`http://localhost:3001/api/v1`

L’**Auth-service** (port 3001) sert de **passerelle** : il proxyfie vers Users, Products, Orders, Communication (messages + notifications), Assistance, etc. Les chemins restent du type `/api/v1/users/...`, `/api/v1/products/...`, etc.

> **Note 2026-06 :** plusieurs microservices ont été fusionnés. Les chemins API **côté client sont inchangés** ; seuls les services cibles internes ont changé (voir tableau ci-dessous).

Les **ports directs** (3002–3007, …) restent documentés ci-dessous pour le debug, Docker healthchecks et appels **inter-services** (header `X-Service-Key` sur les routes `/internal/*`).

**Authentification :** `Authorization: Bearer <access_token>` sur les routes protégées (sauf routes publiques indiquées).

---

## Table des matières

1. Vue d’ensemble des services  
2. Authentification  
3. Utilisateurs & profil  
4. Recherche  
5. Produits  
6. Commandes & panier  
7. Messagerie  
8. Assistance  
9. Abonnements  
10. Favoris 
11. Notifications 
12. Administration 
13. Conventions communes 
14. Mise à jour API (2026-03)

---

## 1. Vue d’ensemble des services

| Service | Port | Base path (accès direct) | Notes |
|--------|------|---------------------------|-------|
| Auth-service | 3001 | `/api/v1/auth` + **proxy** vers les autres préfixes `/api/v1/*` | Entrée unique client |
| Users-service | 3002 | `/api/v1/users`, `/api/v1/favorites`, `/api/v1/subscriptions` | Favoris + abonnements fusionnés |
| Products-service | 3004 | `/api/v1/products`, `/api/v1/search` | Index recherche Mongo fusionné |
| Orders-service | 3005 | `/api/v1/orders`, `/api/v1/cart` | |
| Communication-service | 3006 | `/api/v1/messages`, `/api/v1/notifications`, WebSocket `/ws` | Ex-Messaging + Notifications |
| Assistance-service | 3007 | `/api/v1/assistance` | |
| pepper-primary | 3098 | `/health` (interne) | Pepper crypto externe |

**Services supprimés (fusionnés) :** Search (3003), Subscriptions (3008), Favorites (3009), Notifications (3010), Messaging (renommé Communication).

---

## 2. Authentification

**Service :** Auth-service (port 3001), préfixe `/api/v1/auth`.

### Routes publiques (PoW requis pour signup / login / forgot-password / reset-password)

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/auth/pow-challenge` | Obtenir un challenge Proof of Work |
| POST | `/api/v1/auth/signup` | Inscription |
| POST | `/api/v1/auth/login` | Connexion |
| POST | `/api/v1/auth/forgot-password` | Demande de réinitialisation du mot de passe |
| POST | `/api/v1/auth/reset-password` | Réinitialiser le mot de passe |
| POST | `/api/v1/auth/refresh` | Rafraîchir les tokens (refresh token) |

### Routes authentifiées

| Méthode | Route | Description |
|--------|--------|-------------|
| POST | `/api/v1/auth/logout` | Déconnexion |
| GET | `/api/v1/auth/me` | Profil de l’utilisateur connecté |
| POST | `/api/v1/auth/verify-email` | Vérifier l’email (code 6 chiffres) |
| POST | `/api/v1/auth/send-phone-code` | Envoyer un code SMS |
| POST | `/api/v1/auth/verify-phone` | Vérifier le téléphone |

### Corps des requêtes (résumé)

- **Signup :** `{ username, email, password, firstName?, lastName?, phone?, country? }`
- **Login :** `{ email, password }`
- **Forgot :** `{ email }`
- **Reset :** `{ email, code, newPassword }`
- **Refresh :** `{ refreshToken }`

---

## 3. Utilisateurs & profil

**Service :** Users-service (port 3002), préfixe `/api/v1/users`.  
**Accès client :** via Auth-service → `http://localhost:3001/api/v1/users/...`

Toutes les routes ci-dessous nécessitent une authentification (sauf mention contraire pour `/api/v1/users/:id` profil public si exposé ainsi).

### Profil

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/me` | Profil complet |
| PUT | `/api/v1/users/me` | Modifier le profil |
| DELETE | `/api/v1/users/me` | Supprimer le compte (soft delete) |
| GET | `/api/v1/users/:id` | Profil public (`id` = UUID Auth) |

### Adresses

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/me/addresses` | Liste des adresses |
| POST | `/api/v1/users/me/addresses` | Ajouter une adresse |
| GET | `/api/v1/users/me/addresses/:id` | Détail |
| PUT | `/api/v1/users/me/addresses/:id` | Modifier |
| DELETE | `/api/v1/users/me/addresses/:id` | Supprimer |
| PUT | `/api/v1/users/me/addresses/:id/default` | Définir comme adresse par défaut |

### Commandes (proxy Orders-service)

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/me/orders` | Mes commandes |

*(Les routes favoris, notifications, abonnements sous `/api/v1/users/me/...` sont détaillées dans les sections 9–11.)*

---

## 4. Recherche

**Service :** Search-service (port 3003), préfixe `/api/v1/search`.  
**Accès client :** via Auth-service → `http://localhost:3001/api/v1/search/...`

Token **optionnel**. Routes en principe **publiques**.

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/search/` | Recherche. Query params courants : `q`, `categoryId`, `city`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`, et **`sellerId`** (filtre sur le vendeur / champ indexé `seller_id`, ex. lien `/search?sellerId=...`) |
| GET | `/api/v1/search/suggestions` | Suggestions de recherche |
| GET | `/api/v1/search/suggestions/cities` | Suggestions de villes |
| GET | `/api/v1/search/suggestions/categories` | Suggestions de catégories |
| GET | `/api/v1/search/categories` | Liste des catégories |
| GET | `/api/v1/search/categories/tree` | Arbre des catégories |
| GET | `/api/v1/search/trending` | Produits tendance |
| GET | `/api/v1/search/product/:id` | Détail d’un produit (depuis l’index Mongo) |

---

## 5. Produits

**Service :** Products-service (port 3004), préfixe `/api/v1/products`.  
**Accès client :** via Auth-service → `http://localhost:3001/api/v1/products/...`

### Routes publiques

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/products/:id` | Détail d’un produit (incrémente `views_count`) |
| GET | `/api/v1/products/categories` | Arbre des catégories |
| GET | `/api/v1/products/top-sellers` | Home : meilleures ventes (voir §14) |
| GET | `/api/v1/products/flash-sales` | Home : ventes flash actives (voir §14) |
| GET | `/api/v1/products/seller/:sellerId` | Annonces d’un vendeur. Chaque produit peut inclure **`sellerName`** (libellé public : username, nom ou email via appel interne Auth `GET /internal/users/:sellerId`). Si Auth est indisponible ou utilisateur introuvable, les produits sont renvoyés **sans** `sellerName` (le client peut formater un libellé de secours). |
| GET | `/api/v1/products/:id/reviews` | Avis (paginé) |

### Routes authentifiées

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/products/me` | Mes annonces (vendeur) — le routeur doit enregistrer cette route **avant** `GET /:id` pour éviter que `me` soit pris pour un UUID |
| POST | `/api/v1/products` | Créer un produit (vendeur) |
| PUT | `/api/v1/products/:id` | Modifier (propriétaire) |
| DELETE | `/api/v1/products/:id` | Supprimer (soft delete) |
| PUT | `/api/v1/products/:id/flash-sale` | Activer / mettre à jour réduction flash (voir §14) |
| DELETE | `/api/v1/products/:id/flash-sale` | Retirer la réduction flash |
| POST | `/api/v1/products/:id/reviews` | Ajouter un avis (note 1–5, commentaire) |

---

## 6. Commandes & panier

**Service :** Orders-service (port 3005). **Accès client :** via Auth-service → `/api/v1/cart`, `/api/v1/orders`.

Toutes les routes nécessitent une authentification. 

### Panier

| Méthode | Route | Description |
|--------|--------|-------------|
| POST | `/api/v1/cart/add` | Ajouter au panier `{ productId, quantity }` |
| GET | `/api/v1/cart` | Voir le panier |
| PUT | `/api/v1/cart/:itemId` | Modifier une ligne (`quantity`) |
| DELETE | `/api/v1/cart/:itemId` | Retirer du panier |

### Commandes

| Méthode | Route | Description |
|--------|--------|-------------|
| POST | `/api/v1/orders` | Créer une commande |
| GET | `/api/v1/orders` | Liste des commandes |
| GET | `/api/v1/orders/:id` | Détail |
| PUT | `/api/v1/orders/:id/status` | Modifier le statut (admin / vendeur) |
| POST | `/api/v1/orders/:id/return` | Demander un retour |
| POST | `/api/v1/orders/:id/pay` | Simuler un paiement |

*(Routes admin paiement : voir implémentation actuelle du service — ex. approbation virement.)*

---

## 7. Messagerie

**Service :** Messaging-service (port 3006), préfixe `/api/v1/messages`. **Accès client :** via Auth-service.

Toutes les routes nécessitent une authentification. 

> **Note frontend (2026-03) :** le parcours « fiche produit → contacter le vendeur » a été retiré du client Angular marketplace ; les endpoints ci-dessous restent disponibles pour les autres parcours de l’app.

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/messages/inbox` | Boîte de réception |
| GET | `/api/v1/messages/unread/count` | Nombre de messages non lus |
| GET | `/api/v1/messages/thread/:threadCode` | Fil de conversation |
| GET | `/api/v1/messages/:adId` | Messages liés à une annonce |
| POST | `/api/v1/messages/:adId` | Envoyer un message |
| PUT | `/api/v1/messages/:messageId/read` | Marquer comme lu |

---

## 8. Assistance

**Service :** Assistance-service (port 3007), préfixe `/api/v1/assistance`. **Accès client :** via Auth-service.

### Chatbot (sans auth)

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/assistance/chat/start` | Démarrer le chat (message + boutons) |
| POST | `/api/v1/assistance/chat` | Répondre au chat `{ step, categoryId?, topicId?, satisfied? }` |

### Tickets (auth requise)

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/assistance/tickets` | Mes tickets |
| POST | `/api/v1/assistance/tickets` | Créer un ticket `{ subject, message }` |
| GET | `/api/v1/assistance/tickets/:ticketId` | Détail d’un ticket |

### Admin (rôle admin)

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/assistance/admin/tickets` | Tous les tickets |
| PUT | `/api/v1/assistance/admin/tickets/:ticketId/status` | Changer le statut `{ status }` |
| GET | `/api/v1/assistance/admin/logs` | Logs d’activité |
| POST | `/api/v1/assistance/admin/logs` | Créer une entrée de log |

---

## 9. Abonnements

**Via Users-service (proxy, auth requise)** — accès client : `http://localhost:3001/api/v1/users/...`

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/me/subscription` | Mon abonnement (statut, dates) |
| POST | `/api/v1/users/me/subscription` | Demander un abonnement `{ premiumLevel, studentProof? }` |

**Accès direct Subscriptions-service** (port 3008) :

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/subscriptions/me` | Mon abonnement |
| POST | `/api/v1/subscriptions` | Demander un abonnement |

**Niveaux :** `premium`, `premium_avancee`, `etudiant` (justificatif requis pour étudiant).

---

## 10. Favoris

**Via Users-service (proxy, auth requise)**

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/me/favorites` | Liste des favoris |
| GET | `/api/v1/users/me/favorites/count` | Nombre de favoris |
| GET | `/api/v1/users/me/favorites/:adId/check` | Vérifier si une annonce est en favori |
| POST | `/api/v1/users/me/favorites/:adId` | Ajouter |
| DELETE | `/api/v1/users/me/favorites/:adId` | Retirer |

**Accès direct Favorites-service** (port 3009) :

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/favorites` | Liste (`page`, `limit`) |
| GET | `/api/v1/favorites/count` | Nombre |
| GET | `/api/v1/favorites/:adId/check` | Vérifier |
| POST | `/api/v1/favorites/:adId` | Ajouter |
| DELETE | `/api/v1/favorites/:adId` | Retirer |

---

## 11. Notifications

**Via Users-service (proxy)**

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/me/notifications` | Liste |
| GET | `/api/v1/users/me/notifications/unread` | Nombre de non lues |
| PUT | `/api/v1/users/me/notifications/read-all` | Tout marquer comme lu |
| PUT | `/api/v1/users/me/notifications/:id/read` | Marquer une notification comme lue |

**Accès direct Notifications-service** (port 3010) :

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/notifications` | Liste |
| GET | `/api/v1/notifications/unread/count` | Non lues |
| PUT | `/api/v1/notifications/read-all` | Tout marquer lu |
| PUT | `/api/v1/notifications/:id/read` | Marquer une comme lue |

---

## 12. Administration

**Service :** Users-service (port 3002), préfixe `/api/v1/users/admin`. **Accès client :** via Auth-service.  
Toutes les routes ci-dessous nécessitent le **rôle admin**.

### Utilisateurs

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/admin/roles` | Liste des rôles |
| GET | `/api/v1/users/admin/users` | Liste des utilisateurs (`page`, `limit`, `search`, `role`, `deleted`) |
| GET | `/api/v1/users/admin/users/:id` | Détail |
| PUT | `/api/v1/users/admin/users/:id/role` | Modifier le rôle `{ roleId }` |
| DELETE | `/api/v1/users/admin/users/:id` | Soft delete |
| PUT | `/api/v1/users/admin/users/:id/restore` | Restaurer un compte |

### Abonnements (validation admin)

| Méthode | Route | Description |
|--------|--------|-------------|
| GET | `/api/v1/users/admin/subscriptions/pending` | Demandes en attente |
| PUT | `/api/v1/users/admin/subscriptions/:id/approve` | Valider (1 mois) |
| PUT | `/api/v1/users/admin/subscriptions/:id/reject` | Refuser |

---

## 13. Conventions communes

### Authentification

- **Header :** `Authorization: Bearer <access_token>`
- **Token :** JWT obtenu via `POST /api/v1/auth/login` ou `POST /api/v1/auth/refresh`

### Erreurs

Format courant : `{ "error": "Message d'erreur" }`

| Code HTTP | Signification |
|-----------|----------------|
| 400 | Bad Request — paramètres invalides |
| 401 | Unauthorized — token manquant ou invalide |
| 403 | Forbidden — droits insuffisants |
| 404 | Not Found — ressource introuvable |
| 409 | Conflict — ex. email déjà utilisé |
| 429 | Too Many Requests — rate limit |
| 500 | Internal Server Error |

### Pagination

Paramètres courants : `page`, `limit`.  
Réponse typique : `{ items, pagination: { page, limit, total, pages } }`

### Health check

Chaque service expose : `GET /health` → `{ "status": "ok", "service": "nom-service" }`

### Routes internes (inter-services)

Protégées par `X-Service-Key`. **Non utilisées par le frontend.**  
Exemple : `GET /internal/orders/top-products` (Orders), `GET /internal/users/:id` (Auth, consommé par Products pour `sellerName`).

---

## 14. Mise à jour API (2026-03)
14.1 Produits — endpoints Home métier
Public :
• GET `/api/v1/products/top-sellers?limit=8`
  - Description : retourne les produits classés par quantité vendue (commandes payées).
  - Réponse : `{ products: [{ productId|id, title, price, basePrice, quantitySold, images, ... }] }`
• GET `/api/v1/products/flash-sales?limit=8`
  - Description : retourne uniquement les produits avec réduction flash active.
  - Réponse : `{ products: [...] }`
Seller/Auth :
• PUT `/api/v1/products/:id/flash-sale`
  - Body : `{ "discountPercent": 25 }`
  - Description : active/met à jour la réduction flash d'un produit.
• DELETE `/api/v1/products/:id/flash-sale`
  - Description : retire la réduction flash du produit.

14.2 Orders — route interne d'agrégation
Inter-services (X-Service-Key obligatoire) :
• GET `/internal/orders/top-products?limit=20`
  - Description : agrège les ventes payées par produit.
  - Règle SQL : `SUM(order_items.quantity)` avec filtre `orders.payment_status = 'paid'`.
  - Réponse : `{ "items": [{ "productId": "uuid", "quantitySold": 42 }] }`

14.3 Auth entrée API — comportement proxy produits
Les routes suivantes sont publiques (auth optionnelle) via Auth-service :
• `/api/v1/products/top-sellers`
• `/api/v1/products/flash-sales`

14.4 Flux d'accès vendeur/front
• Depuis `/seller`, clic "Déposer une annonce" :
  - non connecté -> `/login-client?redirect=/seller/dashboard`
  - non vérifié email -> `/verify-email?redirect=/seller/dashboard`
  - vérifié -> `/seller/dashboard`
• Redirection post-login :
  - role `admin` -> `/admin/dashboard`
  - role `assistance` -> `/assistance/dashboard`
  - role `vendeur` -> `/seller/dashboard`
  - role `user` -> `/account`

### 14.5 Catalogue vendeur & libellé `sellerName`

- **`GET /api/v1/products/seller/:sellerId`** : toutes les annonces partagent le même vendeur ; Products-service peut enrichir chaque objet avec **`sellerName`** après un appel Auth **`GET /internal/users/:sellerId`** (username, nom complet ou email selon disponibilité).
- En cas d’échec Auth (timeout, 404, etc.) : la liste de produits est quand même renvoyée **sans** `sellerName` ; le client Angular applique un libellé de secours cohérent (`formatSellerPublicLabel` dans `frontend/src/app/utils/seller-display.ts`).
- La recherche publique peut filtrer par vendeur avec le query param **`sellerId`** sur **`GET /api/v1/search/`** (voir §4).
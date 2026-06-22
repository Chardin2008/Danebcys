# Questions / réponses — Soutenance DANEBCYS

> Guide de préparation à l’oral. Les réponses sont basées sur **l’état réel du projet** (architecture 8 microservices, pepper unique depuis 2026-06, fusion services 2026-06, PostgreSQL + MongoDB, frontend Angular 21).
>
> **Rappel du cahier des charges :** le code qui fonctionne ne suffit pas — il faut **justifier** chaque choix technique et montrer qu’on comprend le système.

---

## Sommaire

1. [Projet et contexte](#1-projet-et-contexte)
2. [Architecture microservices](#2-architecture-microservices)
3. [SQL et NoSQL](#3-sql-et-nosql)
4. [Microservices un par un](#4-microservices-un-par-un)
5. [Sécurité et authentification](#5-sécurité-et-authentification)
6. [Communication entre services](#6-communication-entre-services)
7. [Frontend Angular](#7-frontend-angular)
8. [Évolution et fusions (12 → 8 services)](#8-évolution-et-fusions-12--8-services)
9. [Qualité, documentation et collaboration réseau](#9-qualité-documentation-et-collaboration-réseau)
10. [Outils d’aide (IA) et responsabilité](#10-outils-daide-ia-et-responsabilité)
11. [Questions pièges / scénarios](#11-questions-pièges--scénarios)
12. [Filière réseau — guide complet](#12-filière-réseau--guide-complet)
13. [Tableaux de référence (à connaître par cœur)](#13-tableaux-de-référence-à-connaître-par-cœur)
14. [Flux détaillés pas à pas](#14-flux-détaillés-pas-à-pas)
15. [Script de démo soutenance (10–15 min)](#15-script-de-démo-soutenance-1015-min)
16. [Dépannage — si on vous teste en live](#16-dépannage--si-on-vous-teste-en-live)
17. [Phrases de secours — si vous êtes bloqué](#17-phrases-de-secours--si-vous-êtes-bloqué)
18. [Glossaire simple](#18-glossaire-simple)

---

## 1. Projet et contexte

### Q1 — C’est quoi DANEBCYS ?

**Réponse :**  
DANEBCYS est une **plateforme marketplace** (type Amazon) : des vendeurs publient des annonces, des acheteurs recherchent, mettent en favoris, commandent et paient. Il y a aussi de l’administration (utilisateurs, abonnements, tickets), de la messagerie et un chatbot d’assistance.

Le projet est fait en **architecture microservices**, en collaboration avec la **filière réseau** (déploiement, infra, communication réseau entre services).

---

### Q2 — Quel est votre rôle dans le projet ?

**Réponse :**  
Côté développement : conception logicielle, modélisation des données (MCD dans `docs/MCD-DANEBCYS.md`), architecture applicative, développement **back-end** (Node.js / Express) et **front-end** (Angular), documentation technique (`documentation.md`, `cahier-d-api.md`).

On coordonne avec la filière réseau pour que les services tournent sur le réseau (Docker, ports, healthchecks) et soient déployables indépendamment.

---

### Q3 — Pourquoi une marketplace et pas un simple site vitrine ?

**Réponse :**  
Une marketplace implique plusieurs **acteurs** (acheteur, vendeur, admin, assistance), des **flux transactionnels** (panier, commande, paiement), de la **recherche**, des **avis**, des **abonnements premium** — ce qui justifie une architecture découpée par domaine métier plutôt qu’une application monolithique.

---

## 2. Architecture microservices

### Q4 — Pourquoi des microservices et pas un monolithe ?

**Réponse :**  
Le cahier des charges l’impose. Techniquement, ça permet à chaque service de :

- **fonctionner seul** (son propre code, sa base ou ses collections) ;
- **être déployé indépendamment** (on peut redémarrer Products sans toucher Auth) ;
- **évoluer sans casser les autres** (ex. améliorer la recherche dans Products-service sans modifier Orders).

Le prix à payer : plus de complexité (appels HTTP, cohérence entre bases, observabilité).

---

### Q5 — Combien de microservices avez-vous et lesquels ?

**Réponse :**  
**8 services applicatifs** + **1 service pepper** :

| Service | Port | Rôle court |
|---------|------|------------|
| **Auth-service** | 3001 | Entrée API unique, authentification, proxy |
| **Users-service** | 3002 | Profils, adresses, favoris, abonnements |
| **Products-service** | 3004 | Catalogue, avis, recherche |
| **Orders-service** | 3005 | Panier, commandes, factures |
| **Communication-service** | 3006 | Messages, notifications, WebSocket |
| **Assistance-service** | 3007 | Chatbot, tickets support |
| **pepper-primary** | 3098 | Secret crypto externe (hash mots de passe) |

Le **frontend** ne parle qu’à `http://localhost:3001/api/v1` (Auth-service).

---

### Q6 — Pourquoi Auth-service est la seule entrée pour le client ?

**Réponse :**  
Auth-service joue le rôle de **passerelle (API Gateway)** :

- **CORS** et rate limiting au même endroit ;
- **validation du JWT** avant de transférer la requête ;
- les routes `/internal/*` ne sont **jamais** exposées au public ;
- le frontend n’a qu’**une seule URL** à connaître.

Exemple : quand le client appelle `GET /api/v1/products`, Auth-service vérifie le token si nécessaire, puis **transfère** la requête vers Products-service (port 3004).

---

### Q7 — Comment un service sait-il que la requête vient bien d’un autre service ?

**Réponse :**  
Les routes internes (`/internal/*`) exigent le header **`X-Service-Key`**, partagé via la variable d’environnement `INTER_SERVICE_KEY`. Seuls les microservices du projet connaissent cette clé — pas le navigateur du client.

---

### Q8 — Chaque service peut-il vraiment tourner seul ?

**Réponse :**  
**Oui en théorie**, chaque service a son propre `app.js`, son port, son healthcheck Docker.  
**En pratique**, certains en dépendent pour des fonctions complètes :

- Auth a besoin des **peppers** pour hasher les mots de passe ;
- Orders appelle **Products** pour vérifier le stock et le prix ;
- presque tout appelle **Auth** pour valider un token.

C’est normal en microservices : l’**indépendance de déploiement** ne veut pas dire « zéro dépendance fonctionnelle ».

---

## 3. SQL et NoSQL

### Q9 — Pourquoi PostgreSQL **et** MongoDB ? (contrainte obligatoire)

**Réponse :**  
On utilise les deux parce que les besoins sont différents :

| Besoin | Techno | Exemple dans le projet |
|--------|--------|------------------------|
| Données **relationnelles**, transactions, intégrité | **PostgreSQL** | Comptes, produits, commandes, paiements, adresses |
| Documents **flexibles**, volume, recherche texte | **MongoDB** | Index de recherche, favoris, messages, notifications, tickets |

Il n’y a pas de « bonne base universelle » : on choisit selon le **besoin métier**.

---

### Q10 — Qu’est-ce qui est en SQL et quoi en NoSQL concrètement ?

**Réponse :**

**PostgreSQL — base `auth_service` (Auth-service)**  
`users`, `roles`, `sessions`, `token_blacklist`, vérifications email/téléphone, reset mot de passe.

**PostgreSQL — base `danebcys` (Users, Products, Orders)**  
- Users : `addresses`  
- Products : `products`, `categories`, `reviews`  
- Orders : `cart_items`, `orders`, `order_items`, `payments`

**MongoDB — base `danebcys`**  
- Users-service : `favorites`, `subscriptions`  
- Products-service : `products_index` (recherche)  
- Communication-service : `messages`, `notifications`  
- Assistance-service : `tickets`, `admin_logs`

---

### Q11 — Pourquoi les produits sont en PostgreSQL et la recherche en MongoDB ?

**Réponse :**  
- **PostgreSQL** = source de vérité du catalogue : prix, stock, vendeur, contraintes, transactions (commande qui décrémente le stock).
- **MongoDB `products_index`** = **copie optimisée pour la recherche** (filtres, texte, suggestions). Products-service met à jour l’index quand un produit change.

Avantage : on peut faire évoluer la recherche (filtres, tri) sans alourdir les requêtes SQL du catalogue.  
Limite : pas de transaction unique entre Postgres et Mongo — la cohérence est **applicative** (on ré-indexe après chaque modification).

---

### Q12 — Pourquoi les favoris et abonnements sont en MongoDB et pas en SQL ?

**Réponse :**  
- Structure simple en document (`user_id` + `product_id`, ou état d’abonnement) ;
- pas besoin de jointures complexes ;
- lectures/écritures fréquentes par utilisateur ;
- schéma qui peut évoluer (champs premium, preuves étudiant, etc.) sans migration SQL lourde.

On aurait pu faire en SQL — le choix MongoDB est **cohérent** avec un modèle document par utilisateur, pas une obligation technique absolue. L’important à l’oral : **expliquer le lien besoin ↔ techno**.

---

### Q13 — Comment gérez-vous la cohérence entre bases différentes ?

**Réponse :**  
Les services communiquent par **UUID** (`user_id`, `product_id`, `seller_id`) partagés entre services, **sans clé étrangère inter-bases**.

Exemples :
- Un produit référence `seller_id` = `users.id` dans Auth, mais Postgres Products ne peut pas faire de FK vers une autre base ;
- Si un utilisateur est supprimé (soft delete Auth), les autres services doivent gérer ça dans leur logique (listes vides, erreurs 404, etc.).

C’est un **compromis classique** des microservices : on gagne l’autonomie, on perd les transactions distribuées simples.

---

## 4. Microservices un par un

### Q14 — Auth-service : que fait-il exactement ?

**Réponse :**  
- Inscription, connexion, déconnexion, refresh token ;
- Vérification email / téléphone, mot de passe oublié ;
- **Proxy** de toutes les routes publiques `/api/v1/*` vers les autres services ;
- Routes **internes** : validation token, gestion utilisateurs pour les autres MS ;
- Sécurité : PoW, rate limiting, **blocage IP après 5 échecs login**, alertes email connexion, détection fraude, score de confiance.

**Ne stocke pas** le pepper : il appelle `pepper-primary` (port 3098).

---

### Q15 — Users-service : pourquoi il existe si Auth a déjà les utilisateurs ?

**Réponse :**  
**Séparation des responsabilités** :
- **Auth** = identité, sécurité, credentials, sessions ;
- **Users** = données **profil métier** : adresses de livraison, favoris, abonnements premium, agrégation des commandes (via appel Orders).

Le profil public (nom, pays) peut être lu via Auth ; les adresses et favoris sont du domaine « utilisateur marketplace ».

---

### Q16 — Products-service : quelles sont ses responsabilités ?

**Réponse :**  
- CRUD annonces (vendeur) ;
- Catégories, avis clients ;
- **Recherche** (`/api/v1/search`) — anciennement un service séparé, fusionné ici ;
- Index MongoDB `products_index` synchronisé avec PostgreSQL ;
- Appels vers Users (favori ou non), Orders (top ventes), Auth (infos vendeur).

---

### Q17 — Orders-service : comment fonctionne une commande ?

**Réponse :**  
1. L’utilisateur remplit son **panier** (`cart_items` en PostgreSQL).  
2. À la validation, Orders appelle **Products** pour vérifier prix et stock.  
3. Création de la commande + lignes + paiement (simulé en dev).  
4. Notification via **Communication-service** (`POST /internal/notifications`).  
5. Facture PDF générée côté Orders.

Le panier et les commandes sont **transactionnels** → PostgreSQL est le bon choix.

---

### Q18 — Communication-service : messages et notifications ensemble ?

**Réponse :**  
Oui, fusion 2026-06. Les deux partagent :
- MongoDB pour le stockage ;
- **WebSocket** (`/ws`) pour le temps réel ;
- la validation du token via Auth.

Quand un message ou une notification est créée, le destinataire reçoit un événement WebSocket (`new_message`, `new_notification`) sans recharger la page.

---

### Q19 — Assistance-service : comment marche le chatbot ?

**Réponse :**  
Pas d’IA externe payante : un fichier **JSON** (`chatbot-topics.json`) avec catégories, sujets et réponses prédéfinies (flux type boutons). Si le bot ne peut pas aider → formulaire de **ticket** stocké en MongoDB. L’admin change le statut ; les réponses officielles passent par **email** (Nodemailer), pas par messagerie in-app.

**Pourquoi ce choix :** coût nul, réponses maîtrisées, maintenance simple (éditer le JSON).

---

### Q20 — À quoi sert pepper-primary ? (et pourquoi plus qu’un seul ?)

**Réponse actuelle :**  
`pepper-primary` est un microservice léger qui répond `GET /pepper` avec un **secret** (si la clé `X-Service-Key` est correcte). Auth l’utilise pour hasher les mots de passe : `scrypt(password + pepper, salt)`.

**Avantage :** même si la base Auth est volée, l’attaquant n’a pas le pepper.  
**Inconvénient :** Auth ne démarre pas correctement si pepper-primary est down.

**Évolution (important pour la soutenance) :**  
Au départ, nous avions **deux** microservices pepper (`pepper-primary` + `pepper-service`), combinés par HMAC-SHA256 — idée de **défense en profondeur** : compromettre un service ne donnait pas le pepper final.

Nous sommes **revenus à un seul pepper** (juin 2026) parce que :
1. Dans notre déploiement Docker, **les deux secrets étaient dans le même `.env.docker`** — pas d’isolation réelle ;
2. Auth connaissait **les deux clés** de toute façon ;
3. **Double dépendance** au démarrage (2 healthchecks) pour un gain sécurité faible en local ;
4. Le **vrai apport** est d’externaliser le pepper hors d’Auth/PostgreSQL — **un seul service suffit** pour ça.

**Phrase clé à l’oral :** *« On a testé le double pepper pour illustrer la séparation des secrets, puis on a simplifié quand on a constaté que, dans notre infra, un pepper externe unique apportait déjà 95 % du bénéfice. »*

En production à grande échelle, on pourrait remettre une séparation forte (Vault, KMS, équipes différentes) — mais ce n’était pas pertinent pour notre stack étudiante.

---

## 5. Sécurité et authentification

### Q21 — Pourquoi JWT « maison » et pas une librairie (jsonwebtoken) ?

**Réponse :**  
Choix pédagogique et de contrôle : on implémente HMAC-SHA256 + Base64URL nous-mêmes (`utils/jwt.js`). On comprend exactement ce qui est signé et vérifié.  
**Limite :** pas de RS256, maintenance manuelle — acceptable pour un projet étudiant, à challenger en production.

---

### Q22 — C’est quoi le Proof of Work (PoW) sur login/inscription ?

**Réponse :**  
Avant login ou signup, le client doit résoudre un **challenge** : trouver un nombre (`nonce`) tel que le hash SHA256 commence par N zéros.  
**But :** ralentir les bots et la force brute — le coût est côté client, pas côté serveur.

---

### Q23 — Access token vs refresh token ?

**Réponse :**  
- **Access token** (JWT court, ~15 min) : envoyé à chaque requête API.  
- **Refresh token** (long, stocké hashé en base `sessions`) : sert à obtenir un nouvel access token sans se reconnecter.

Au **logout** ou **reset mot de passe**, on révoque les tokens (`token_blacklist` + incrément de `token_version`).

---

### Q23bis — Que se passe-t-il après 5 mots de passe incorrects ?

**Réponse :**  
Mécanisme dans `loginSecurity.service.js` + middleware `loginIpGuard` :

| Étape | Comportement |
|-------|----------------|
| 1 à 4 échecs | Message « Email ou mot de passe incorrect » + **tentatives restantes** |
| **5ᵉ échec** | **Blocage temporaire de l'adresse IP** (30 min par défaut) |
| Compte existant | **Email d'alerte** : IP bloquée, nombre de tentatives |
| IP bloquée | `403` sur `/login` avec en-tête `Retry-After` |

Compteur par **adresse IP** (fenêtre 15 min), en mémoire.

**Variables :** `LOGIN_MAX_ATTEMPTS=5`, `LOGIN_ATTEMPT_WINDOW_MS`, `LOGIN_IP_BLOCK_MS`.

---

### Q23ter — Email à chaque connexion réussie ?

**Réponse :**  
Oui. Après un login valide, Auth envoie un email avec **date**, **navigateur** (User-Agent), **IP** et **position approximative** (géolocalisation IP via ip-api.com ; indisponible en localhost).

Fichiers : `mail.service.js`, `geoip.service.js`, `utils/browser.js`.

---

### Q24 — Comment empêchez-vous un client d’appeler directement Products-service (port 3004) ?

**Réponse :**  
En production réseau, la filière réseau peut **firewall** : seul le port 3001 est public. Les autres ports ne sont accessibles qu’entre conteneurs Docker.  
Côté code, les routes sensibles des autres services vérifient quand même le token ou la clé inter-services.

---

## 6. Communication entre services

### Q25 — Comment les services se parlent-ils ?

**Réponse :**  
**HTTP** natif (module `http`/`https` de Node.js), sans Axios. Chaque client (`authClient.js`, `productsClient.js`, etc.) construit une requête vers l’URL du service cible.

Exemple : Orders → Products : `GET http://products-service:3004/internal/products/:id`

---

### Q26 — Pourquoi pas Kafka / RabbitMQ / gRPC ?

**Réponse :**  
Pour notre échelle et le cahier des charges, **HTTP synchrone** suffit et reste simple à déboguer. Une file de messages serait utile pour des pics de charge ou des traitements asynchrones massifs — pas notre priorité actuelle. On peut l’envisager en évolution (ex. envoi d’emails en masse).

---

### Q27 — Que se passe-t-il si Products-service est down pendant une commande ?

**Réponse :**  
Orders ne peut pas vérifier le stock → la commande **échoue** avec une erreur (502/503). C’est le comportement attendu : mieux vaut échouer que vendre un produit introuvable.  
En production on ajouterait retry, circuit breaker, file d’attente.

---

## 7. Frontend Angular

### Q28 — Pourquoi Angular ?

**Réponse :**  
Exigence du cahier des charges (section front-end). Angular 21 apporte structure par **composants**, **services**, **routing**, **guards** (protection des routes vendeur/admin), et une base solide pour une grosse application marketplace.

---

### Q29 — Comment le frontend appelle-t-il le backend ?

**Réponse :**  
Une seule constante : `API_BASE_URL = 'http://localhost:3001/api/v1'` dans `frontend/src/app/core/api.constants.ts`.

Tous les services Angular (`auth.service.ts`, `product.service.ts`, etc.) construisent leurs URLs à partir de là. Le frontend **ne connaît pas** les ports 3002, 3004, etc.

---

### Q30 — Comment organisez-vous le code Angular ?

**Réponse :**  
- `pages/` : écrans (recherche, panier, compte, admin, vendeur) ;
- `components/` : blocs réutilisables (header, footer, nav) ;
- `services/` : appels API et logique partagée ;
- `core/` : constantes, guards, routes notifications ;
- Guards pour bloquer l’accès vendeur/admin sans le bon rôle.

Séparation claire = critère d’évaluation du front (lisibilité, structure, ergonomie).

---

### Q31 — Temps réel côté frontend ?

**Réponse :**  
`realtime.service.ts` ouvre une connexion WebSocket vers Communication-service (`ws://...:3006/ws?token=...`). Écoute `new_message` et `new_notification` pour mettre à jour l’UI sans refresh.

---

## 8. Évolution et fusions (12 → 8 services)

### Q32 — Vous aviez 12 services, maintenant 8 : pourquoi fusionner ?

**Réponse :**  
Critère du cahier des charges : **capacité à adapter l’architecture**. On a constaté que certains services n’avaient **pas assez de logique propre** pour justifier un déploiement séparé :

| Ancien service | Fusionné dans | Raison |
|----------------|---------------|--------|
| Search (3003) | Products-service | Même domaine « catalogue » |
| Favorites (3009) | Users-service | Lié au compte utilisateur |
| Subscriptions (3008) | Users-service | État premium = compte |
| Notifications (3010) | Communication-service | Même temps réel / WS |

**Important :** les URLs client n’ont pas changé (`/api/v1/search`, `/favorites`, etc.) — Auth-service redirige toujours vers le bon endroit.

---

### Q33 — Est-ce que fusionner ne va pas à l’encontre des microservices ?

**Réponse :**  
Non, si la fusion est **justifiée par le domaine métier**. Un microservice trop petit crée de la complexité réseau sans bénéfice. On garde des services **autonomes par domaine** : Auth, Users, Products, Orders, Communication, Assistance.

Microservices ≠ « un service par table SQL ».

---

### Q34 — Si on vous impose une nouvelle contrainte en cours d’année, comment adaptez-vous ?

**Réponse (méthode) :**  
1. Identifier le **domaine impacté** (ex. nouveau type de paiement → Orders).  
2. Vérifier si ça casse les **frontières** actuelles.  
3. Modifier **un service** en priorité, garder les contrats API stables pour le frontend.  
4. Mettre à jour la doc et les tests.

Exemple réel déjà fait : fusion Search dans Products sans changer l’URL `/api/v1/search`.

---

### Q34bis — Pourquoi être passés de 2 peppers à 1 ?

**Réponse :**  
Même logique que les fusions métier (Q32) : **adapter l’architecture** quand la complexité ne sert plus le but.

| Étape | Architecture pepper | Constat |
|-------|---------------------|---------|
| **V1** | `pepper-primary` + `pepper-service`, combinés HMAC-SHA256 | Démo pédagogique de compartimentage |
| **V2 (actuelle)** | `pepper-primary` seul | Secrets centralisés dans `.env.docker` → le 2ᵉ n’isolait rien en pratique |

**Ce qu’on garde :** pepper **hors** du code Auth et **hors** de PostgreSQL.  
**Ce qu’on retire :** 2ᵉ conteneur, 2ᵉ healthcheck, variables `PEPPER_SECONDARY_*`.  
**Script de vérif :** `node scripts/test-pepper-config.js`.

Si le jury demande « vous reculez sur la sécurité ? » → Non : on **supprime une illusion d’isolation**, pas le pepper lui-même.

---

## 9. Qualité, documentation et collaboration réseau

### Q35 — Où est la documentation du projet ?

**Réponse :**  
- `documentation.md` / `doc-tech.md` : architecture, choix, difficultés ;
- `cahier-d-api.md` : inventaire des routes ;
- `docs/MCD-DANEBCYS.md` : modèle de données ;
- `README.md` : démarrage rapide ;
- Commentaires dans le code de chaque microservice ;
- `frontend/DOCUMENTATION.md` : routes, guards, UX.

---

### Q36 — Comment travaillez-vous avec la filière réseau ?

**Réponse :**  
- **Docker Compose** : chaque service a un port, un healthcheck, des variables d’env ;
- les services communiquent par **noms DNS Docker** (`http://users-service:3002`) ;
- la filière réseau gère firewall, exposition des ports, éventuellement reverse proxy en prod ;
- nous fournissons les **ports**, **dépendances** (`depends_on`) et **besoins réseau** (qui parle à qui).

---

### Q37 — Comment testez-vous le projet ?

**Réponse :**  
- Healthchecks : `curl http://localhost:3001/health` (etc.) ;
- Scripts : `audit-env.js`, `audit-frontend.js`, `test-pepper-config.js` ;
- Tests unitaires par service (`npm test` dans pepper, Communication, Users, Products) ;
- Tests manuels via le frontend Angular sur `localhost:4200`.

---

## 10. Outils d’aide (IA) et responsabilité

### Q38 — Vous avez utilisé des outils d’aide (IA, Cursor) : est-ce autorisé ?

**Réponse :**  
Oui, **à condition** de comprendre et pouvoir expliquer **chaque ligne** et chaque choix. Le cahier des charges dit explicitement : *« L’étudiant reste responsable de chaque ligne produite »* et *« produire du code sans en comprendre le fonctionnement sera pénalisé »*.

---

### Q39 — Comment prouver que vous comprenez le code généré ou aidé ?

**Réponse :**  
- expliquer le flux d’une requête (ex. ajout au panier) de bout en bout ;
- justifier SQL vs Mongo pour un cas précis ;
- montrer où Auth **redirige** vers un autre service (`public.routes.js`) ;
- expliquer ce qu’on changerait si on ajoutait une fonctionnalité.

Ce document et les commentaires dans le code servent justement à ça.

---

## 11. Questions pièges / scénarios

### Q40 — « Montrez-moi le chemin quand un utilisateur ajoute un produit au panier »

**Réponse :**  
1. Frontend : `POST /api/v1/cart` → Auth-service (3001).  
2. Auth valide le JWT, ajoute les headers `X-User-Id`, proxy vers Orders-service (3005).  
3. Orders écrit dans `cart_items` (PostgreSQL).  
4. Réponse JSON au frontend → mise à jour du panier.

---

### Q41 — « Montrez-moi le chemin d’une recherche "iphone" »

**Réponse :**  
1. Frontend : `GET /api/v1/search?q=iphone` → Auth (3001).  
2. Auth proxy vers Products-service `/api/v1/search` (3004).  
3. Products interroge MongoDB `products_index` (pas PostgreSQL directement).  
4. Résultats renvoyés au client.

---

### Q42 — « Vous aviez deux peppers, pourquoi n’en garder qu’un ? »

**Réponse :**  
Voir **Q20** et **Q34bis**. En résumé : le double pepper n’avait de sens que si les secrets sont sur des **infra distinctes**. Chez nous (Docker local, un seul `.env.docker`), les deux valeurs vivaient au même endroit — le 2ᵉ service ajoutait de la complexité sans vrai gain. On a conservé **pepper-primary** comme secret externe unique ; le script `test-pepper-config.js` vérifie que `docker-compose.yml` ne référence plus `pepper-service`.

---

### Q43 — « Pourquoi pas une seule base MongoDB pour tout ? »

**Réponse :**  
Les **commandes et paiements** ont besoin de **transactions ACID** (tout réussit ou tout échoue), de relations strictes (commande → lignes → paiement), et de contraintes d’intégrité. MongoDB est moins adapté pour ça que PostgreSQL. À l’inverse, forcer les messages/notifications en SQL alourdirait le schéma sans gain clair.

---

### Q44 — « Pourquoi pas une seule base PostgreSQL pour tout ? »

**Réponse :**  
On pourrait stocker les messages en JSONB, mais la **recherche full-text** à grande échelle, les **notifications** par utilisateur et les **logs** se prêtent bien au modèle document MongoDB. La contrainte du projet demande **les deux** — notre répartition est défendable techniquement.

---

### Q45 — « Comment un vendeur publie une annonce ? »

**Réponse :**  
1. Frontend vendeur (guard rôle `vendeur`) : `POST /api/v1/products` avec JWT.  
2. Auth → Products-service.  
3. Insert PostgreSQL `products` + mise à jour index MongoDB `products_index`.  
4. Le produit apparaît en recherche et sur la boutique `/boutique/:sellerId`.

---

### Q46 — « Différence entre messagerie et assistance ? »

**Réponse :**  
- **Communication-service** : échanges **entre utilisateurs** (acheteur ↔ vendeur), temps réel.  
- **Assistance-service** : support **plateforme** (bot + tickets), canal email pour les réponses admin.

Deux domaines différents → deux services.

---

### Q47 — « Si je vous demande d’ajouter un service de livraison demain ? »

**Réponse :**  
Créer un **Delivery-service** avec sa propre base, exposer des routes `/internal/delivery`, faire appeler Orders après paiement, ajouter une route proxy dans Auth `/api/v1/delivery` si besoin client. Orders reste responsable de la commande ; Delivery du statut colis — **séparation des responsabilités**.

---

### Q48 — « Expliquez le login de A à Z »

**Réponse :**  
1. Frontend demande un challenge : `GET /api/v1/auth/pow-challenge`.  
2. Le navigateur calcule le PoW (nonce).  
3. `POST /api/v1/auth/login` — middleware **`loginIpGuard`** refuse si l'IP est bloquée.  
4. Auth vérifie le PoW, récupère le pepper externe, vérifie le hash scrypt du mot de passe.  
5. Si échec : compteur IP (+ email d'alerte si 5ᵉ échec et compte existant).  
6. Si succès : JWT + refresh token, **email** « nouvelle connexion » (navigateur, IP, position).  
7. Le frontend stocke les tokens dans `Authorization: Bearer ...`.

---

### Q49 — « C’est quoi les rôles dans l’application ? »

**Réponse :**  
Quatre rôles en base (`Auth-service/init.sql`) :

| Rôle | Qui c’est | Accès principal |
|------|-----------|-----------------|
| `user` | Acheteur | Panier, commandes, favoris, avis |
| `vendeur` | Vendeur | CRUD produits, dashboard vendeur, commandes reçues |
| `assistance` | Support | Tickets, logs, dashboard assistance |
| `admin` | Administrateur | Utilisateurs, abonnements, catégories, paiements |

Le rôle est dans le JWT et propagé aux autres services via `X-User-Role`.

---

### Q50 — « Pourquoi le WebSocket passe par le port 3006 et pas 3001 ? »

**Réponse :**  
Le WebSocket est géré par **Communication-service** (messages + notifications temps réel). Auth-service proxy le REST, mais le WS est une **connexion directe** vers `ws://localhost:3006/ws?token=...` (constante `WS_BASE_URL` dans le frontend).  
En production réseau, la filière peut mettre un reverse proxy qui route `/ws` vers Communication-service.

---

## 12. Filière réseau — guide complet

> Section dédiée aux questions du jury **réseau / infra**. C’est souvent là qu’on coince si on ne connaît pas les ports et Docker.

### Q51 — Quels ports sont exposés et pourquoi ?

**Réponse :**

| Port | Service | Public ? | Pourquoi |
|------|---------|----------|----------|
| **4200** | Frontend Angular | Oui (navigateur) | Interface utilisateur |
| **3001** | Auth-service | **Oui — seule API publique** | Gateway + auth |
| 3002 | Users-service | Non idéalement | Appelé par Auth ou inter-services |
| 3004 | Products-service | Non idéalement | Idem |
| 3005 | Orders-service | Non idéalement | Idem |
| 3006 | Communication-service | Oui pour WS | REST via 3001, WebSocket souvent direct |
| 3007 | Assistance-service | Non idéalement | Idem |
| 3098 | pepper-primary | **Jamais public** | Secret crypto, réseau interne uniquement |
| 5432 | PostgreSQL | **Jamais public** | Base de données |
| 27017 | MongoDB | **Jamais public** | Base de données |

**Phrase clé :** *« Seul le port 3001 doit être accessible depuis Internet en production ; le reste communique sur le réseau Docker interne. »*

---

### Q52 — Comment les conteneurs se trouvent-ils entre eux ?

**Réponse :**  
Docker Compose crée un **réseau virtuel** partagé. Chaque service a un **nom DNS** = son nom dans `docker-compose.yml` :

- `http://auth-service:3001` (pas `localhost` depuis un autre conteneur)
- `http://users-service:3002`
- `http://postgres:5432`
- `mongodb://mongo:27017`

**Erreur classique :** mettre `localhost:3002` dans le `.env` Docker d’Auth → ça pointe vers le conteneur Auth lui-même, pas Users. D’où les URLs `http://users-service:3002` dans `docker-compose.yml`.

---

### Q53 — C’est quoi `depends_on` et les healthchecks ?

**Réponse :**  
- **`depends_on: condition: service_healthy`** = un service n’attaque pas son démarrage tant que l’autre n’est pas prêt.  
  Ex. : Auth attend que Postgres et **pepper-primary** soient **healthy** avant de démarrer.
- **Healthcheck** = Docker appelle régulièrement `/health` (ou `pg_isready`) pour savoir si le service vit.

**Ordre de démarrage logique :**
1. Postgres + Mongo  
2. pepper-primary (3098)  
3. Auth-service  
4. Users, Products, Orders (dépendent de Postgres et souvent Auth)  
5. Communication (Mongo + Auth + Products)  
6. Assistance (Mongo + Auth)

---

### Q54 — Où sont stockées les données ? (volumes Docker)

**Réponse :**  
- `postgres_data` → persistance PostgreSQL (utilisateurs, produits, commandes)  
- `mongo_data` → persistance MongoDB (favoris, messages, index recherche, tickets)

`docker compose down -v` **efface tout** — à ne pas faire avant une démo sans backup.

---

### Q55 — Comment la filière réseau et les devs se répartissent le travail ?

**Réponse :**

| Filière dev (vous) | Filière réseau |
|--------------------|----------------|
| Code des microservices | Firewall, VLAN, routage |
| `docker-compose.yml`, ports, healthchecks | Exposition publique (reverse proxy Nginx/Traefik) |
| Variables d’env, secrets (`.env.docker`) | Certificats HTTPS, DNS |
| Documentation API (`cahier-d-api.md`) | Monitoring, logs centralisés |
| Tests fonctionnels | Sécurité réseau (ports fermés sauf 3001/443) |

**Phrase clé :** *« Nous livrons les services containerisés et le schéma de communication ; la filière réseau sécurise l’exposition et le routage en production. »*

---

### Q56 — Dev local vs Docker : quelle différence réseau ?

**Réponse :**

| Contexte | URLs entre services |
|----------|---------------------|
| **Docker Compose** | `http://users-service:3002` (noms Docker) |
| **Dev local sans Docker** | `http://localhost:3002` (chaque service sur la machine) |

Le frontend, lui, appelle toujours `http://localhost:3001/api/v1` car il tourne **hors** Docker.

---

### Q57 — HTTPS en production : comment ça s’intègre ?

**Réponse :**  
Aujourd’hui en dev : HTTP. En prod (filière réseau) :
- Nginx ou Traefik en **reverse proxy** sur le port 443 ;
- terminaison TLS côté proxy ;
- le proxy redirige vers `auth-service:3001` ;
- `CORS_ORIGINS` et `API_BASE_URL` du frontend passent en `https://...`.

Les microservices **entre eux** restent en HTTP sur le réseau interne (réseau Docker privé) — c’est courant.

---

### Q58 — Quels headers HTTP sont importants dans notre architecture ?

**Réponse :**

| Header | Qui l’envoie | Rôle |
|--------|--------------|------|
| `Authorization: Bearer <token>` | Frontend → Auth | Jeton utilisateur |
| `X-Service-Key` | Microservice → microservice | Clé inter-services (routes `/internal`) |
| `X-User-Id`, `X-User-Role`, `X-User-Email` | Auth → autres MS (proxy) | Identité déjà validée |
| `X-Request-Id` | Auth (proxy) | Traçabilité d’une requête |
| `X-Client-Ip` | Auth (proxy) | IP réelle du client |

Le client **ne doit jamais** envoyer `X-Service-Key` ni `X-User-Id` — Auth les retire (`proxy.js`).

---

### Q59 — Pourquoi CORS est sur Auth-service uniquement ?

**Réponse :**  
Le navigateur ne parle qu’à **une origine API** (`localhost:3001`). Si chaque microservice gérait son CORS, il faudrait autoriser 3002, 3004, 3005… et on exposerait plusieurs origines API. Centraliser sur Auth simplifie la sécurité et correspond au rôle de **gateway**.

---

### Q60 — Comment prouver que `/internal` n’est pas accessible publiquement ?

**Réponse :**  
1. Montrer `Auth-service/src/routes/internal.routes.js` : middleware `serviceAuth` (clé obligatoire).  
2. Tenter `curl http://localhost:3001/internal/users` **sans** `X-Service-Key` → doit renvoyer 401/403.  
3. Expliquer qu’en prod, seul Auth expose le port ; les `/internal` des autres services ne sont pas mappés vers l’extérieur.

---

## 13. Tableaux de référence (à connaître par cœur)

### Tableau A — Toutes les redirections Auth-service (fichier `public.routes.js`)

| URL client (`/api/v1/...`) | Service cible | Port | Connexion requise ? |
|----------------------------|---------------|------|---------------------|
| `/auth/*` | Auth (local) | 3001 | Selon route |
| `/users/*` | Users-service | 3002 | Oui, sauf GET profil public par ID |
| `/products/*` | Products-service | 3004 | GET catalogue = optionnel ; écriture = oui |
| `/search/*` | Products-service | 3004 | Optionnel |
| `/cart/*` | Orders-service | 3005 | Oui |
| `/orders/*` | Orders-service | 3005 | Oui |
| `/messages/*` | Communication-service | 3006 | Oui |
| `/notifications/*` | Communication-service | 3006 | Oui |
| `/assistance/*` | Assistance-service | 3007 | Chat public ; reste = oui |
| `/subscriptions/*` | Users-service | 3002 | Oui |
| `/favorites/*` | Users-service | 3002 | Oui |

### Tableau B — Qui appelle qui (inter-services)

| Appelant | Appelé | Route exemple | Pourquoi |
|----------|--------|---------------|----------|
| Auth | pepper-primary | `GET /pepper` | Hash mot de passe |
| Auth | Communication | `POST /internal/notifications` | Alerte fraude admin |
| Users | Auth | `POST /internal/validate-token` | Vérifier JWT |
| Users | Communication | `POST /internal/notifications` | Notif abonnement |
| Products | Auth | validate-token, users | Avis, vendeur |
| Products | Users | favoris | `isFavorite` sur fiche produit |
| Products | Orders | top ventes | Classements |
| Orders | Auth | validate-token | Sécurité |
| Orders | Products | `GET /internal/products/:id` | Stock, prix |
| Orders | Communication | `POST /internal/notifications` | Commande confirmée |
| Communication | Auth | validate-token | WS + REST |
| Communication | Products | infos produit | Contexte message |
| Assistance | Auth | validate-token | Tickets |
| Tous les MS | Auth | `/internal/*` | Identité |

### Tableau C — Fichiers à ouvrir si le jury demande « montrez-moi dans le code »

| Sujet | Fichier |
|-------|---------|
| Redirections API | `Auth-service/src/routes/public.routes.js` |
| Proxy HTTP | `Auth-service/src/services/proxy.js` |
| Routes login/inscription | `Auth-service/src/routes/auth.routes.js` |
| Routes internes Auth | `Auth-service/src/routes/internal.routes.js` |
| Config ports Docker | `docker-compose.yml` |
| URL frontend | `frontend/src/app/core/api.constants.ts` |
| Routes Angular | `frontend/src/app/app.routes.ts` |
| Rôles en base | `Auth-service/init.sql` |
| MCD données | `docs/MCD-DANEBCYS.md` |

### Tableau D — Bases de données par service

| Service | PostgreSQL | MongoDB |
|---------|------------|---------|
| Auth | `auth_service` (users, sessions…) | — |
| Users | `danebcys.addresses` | favorites, subscriptions |
| Products | products, categories, reviews | products_index |
| Orders | cart, orders, payments | — |
| Communication | — | messages, notifications |
| Assistance | — | tickets, admin_logs |

---

## 14. Flux détaillés pas à pas

### Flux 1 — Inscription acheteur

```
Navigateur → POST /api/v1/auth/signup (Auth 3001)
  → PoW vérifié
  → Auth appelle pepper-primary:3098
  → Hash mot de passe → INSERT users (PostgreSQL auth_service)
  → Envoi email vérification (Nodemailer)
  → Retour tokens au frontend
```

### Flux 2 — Ajout au panier

```
Navigateur → POST /api/v1/cart (Auth 3001)
  → JWT validé → headers X-User-Id ajoutés
  → Proxy → Orders-service:3005 /api/v1/cart
  → INSERT/UPDATE cart_items (PostgreSQL danebcys)
  → JSON panier → navigateur
```

### Flux 3 — Passage commande

```
Navigateur → POST /api/v1/orders (Auth → Orders)
  → Orders lit le panier (SQL)
  → Pour chaque ligne : GET Products /internal/products/:id (vérif stock + prix)
  → Transaction SQL : order + order_items + payment + décrément stock (via appel Products)
  → POST Communication /internal/notifications (acheteur + vendeur)
  → Facture PDF
```

### Flux 4 — Recherche « iphone »

```
Navigateur → GET /api/v1/search?q=iphone (Auth → Products)
  → Products interroge MongoDB collection products_index
  → (Pas PostgreSQL directement)
  → Liste produits → navigateur
```

### Flux 5 — Vendeur publie une annonce

```
Navigateur (rôle vendeur) → POST /api/v1/products
  → Auth vérifie JWT + rôle
  → Products : INSERT PostgreSQL products
  → Products : upsert MongoDB products_index
  → Produit visible en recherche
```

### Flux 6 — Demande d’abonnement premium

```
Utilisateur → POST /api/v1/subscriptions (Auth → Users)
  → Users : document MongoDB subscriptions (statut pending)
  → Admin → PUT approve (Users)
  → Users appelle Auth PUT /internal/users/:id/premium
  → Notification via Communication
```

### Flux 7 — Message temps réel

```
Expéditeur → POST /api/v1/messages (Auth → Communication)
  → INSERT MongoDB messages
  → Communication pousse WebSocket new_message au destinataire connecté
  → Frontend realtime.service.ts met à jour l’UI
```

---

## 15. Script de démo soutenance (10–15 min)

> **Avant la soutenance :** lancer `docker compose --env-file .env.docker up --build` + `cd frontend && npm start`. Vérifier `curl http://localhost:3001/health`.

| Minute | Action | Ce que vous dites |
|--------|--------|-------------------|
| **0–1** | Ouvrir schéma / README | « DANEBCYS est une marketplace en 8 microservices. Le client ne parle qu’au port 3001. » |
| **1–2** | Montrer `docker-compose.yml` | « Postgres, Mongo, pepper-primary, puis les services métier. Healthchecks et depends_on pour l’ordre de démarrage. » |
| **2–3** | Montrer `public.routes.js` | « Chaque préfixe /api/v1 est proxyfié vers le bon service — les fusions sont transparentes pour le frontend. » |
| **3–4** | Ouvrir `localhost:4200` | « Frontend Angular 21, une seule URL API dans api.constants.ts. » |
| **4–5** | Recherche sans connexion | « GET /search → Products → MongoDB products_index, pas besoin d’être connecté. » |
| **5–6** | Fiche produit + favori | « Connexion requise pour favori → Users-service, collection Mongo favorites. » |
| **6–7** | Ajout panier + commande | « Orders en PostgreSQL, vérif stock via appel interne Products. » |
| **7–8** | Montrer MCD (`docs/MCD-DANEBCYS.md`) | « SQL pour le transactionnel, Mongo pour documents et recherche — choix justifiés par le besoin. » |
| **8–9** | Login (optionnel) | « PoW anti-bot, pepper externe, JWT maison, refresh token en base. » |
| **9–10** | Espace vendeur ou admin | « Guards Angular + rôle dans le JWT. Admin valide les abonnements. » |
| **10–11** | Assistance / chatbot | « Pas d’IA payante : JSON + tickets MongoDB, réponses par email. » |
| **11–12** | `curl /health` sur 2–3 services | « Chaque service est vivant et testable indépendamment. » |
| **12–15** | Questions jury | Utiliser sections 12, 16, 17 si blocage |

**Plan B si Docker plante :** montrer les fichiers `public.routes.js`, `docker-compose.yml`, MCD, et expliquer les flux section 14 à l’oral.

---

## 16. Dépannage — si on vous teste en live

### « Le frontend affiche erreur réseau / CORS »

**Réponse :**  
- Auth-service (3001) est-il up ? `curl http://localhost:3001/health`  
- `CORS_ORIGINS` dans `.env.docker` contient-il `http://localhost:4200` ?  
- `API_BASE_URL` pointe bien vers 3001, pas 3004.

### « 502 Bad Gateway sur /api/v1/products »

**Réponse :**  
- Products-service down ou pas encore healthy.  
- Auth proxy vers `http://products-service:3004` — si Products crash, Auth renvoie 502.  
- Vérifier : `curl http://localhost:3004/health`

### « Login impossible »

**Réponse :**  
- pepper-primary doit être up (Auth en dépend).  
- `curl http://localhost:3098/health`  
- PoW : le frontend doit d’abord appeler `/auth/pow-challenge`.

### « WebSocket ne connecte pas »

**Réponse :**  
- Communication-service (3006) doit tourner.  
- URL : `ws://localhost:3006/ws?token=ACCESS_TOKEN`  
- Token expiré = connexion refusée → refresh token d’abord.

### « Base vide après redémarrage »

**Réponse :**  
- `docker compose down -v` supprime les volumes.  
- Orders fait `npm run db:init` au démarrage Docker pour créer les tables `danebcys`.  
- Auth exécute `init.sql` pour `auth_service`.

### « INTER_SERVICE_KEY invalide »

**Réponse :**  
- La même clé doit être dans **tous** les `.env` / `docker-compose` des services.  
- Script : `node scripts/audit-env.js`

---

## 17. Phrases de secours — si vous êtes bloqué

Utilisez ces formules pour gagner du temps et montrer que vous comprenez le fond :

| Situation | Phrase à dire |
|-----------|---------------|
| Question technique précise oubliée | « Je ne me souviens pas du détail exact, mais le principe est que Auth centralise la sécurité et proxyfie vers le service métier concerné — je peux vous montrer `public.routes.js`. » |
| On vous demande un port | « Je connais les principaux : 3001 entrée API, 3002 users, 3004 products, 3005 orders, 3006 communication, 3007 assistance — le détail est dans le README et docker-compose. » |
| SQL vs Mongo hésitation | « PostgreSQL quand j’ai besoin de transactions et relations strictes ; MongoDB quand j’ai des documents flexibles ou de la recherche — je peux donner l’exemple des commandes vs favoris. » |
| Pourquoi microservices | « Pour déployer et faire évoluer chaque domaine métier séparément, au prix d’appels réseau et de cohérence applicative. » |
| Code généré par IA | « L’outil m’a aidé à aller plus vite, mais chaque choix est documenté et je peux expliquer le flux de bout en bout — par exemple une commande passe par Auth, Orders, Products et Communication. » |
| Fusion de services | « On a réduit 12 à 8 services quand le découpage ne portait plus un vrai domaine métier, sans changer les URLs côté client. » |
| Question réseau difficile | « En production la filière réseau expose uniquement 443 vers Auth ; les autres ports restent sur le réseau Docker interne. » |
| Vous ne savez pas | « C’est une piste d’amélioration qu’on n’a pas encore implémentée — aujourd’hui on fait X, et l’évolution serait Y. » **(Ne jamais inventer un faux détail.)** |

---

## 18. Glossaire simple

| Mot | Signification simple |
|-----|---------------------|
| **Microservice** | Une brique du projet qui fait un métier précis, avec son propre code et souvent sa base |
| **Gateway (Auth)** | La porte d’entrée : tout le trafic client passe par là |
| **Proxy** | Auth reçoit la requête et la renvoie telle quelle vers un autre service |
| **JWT** | Jeton de connexion signé, courte durée |
| **Refresh token** | Jeton long pour renouveler le JWT sans retaper le mot de passe |
| **PoW** | Petit calcul anti-robot avant login |
| **Blocage IP login** | 5 échecs de mot de passe → IP bannie temporairement + email d'alerte |
| **Alerte connexion** | Email à chaque login réussi (navigateur, IP, position) |
| **Pepper** | Secret externe ajouté au hash du mot de passe |
| **X-Service-Key** | Mot de passe entre microservices (routes internes) |
| **UUID** | Identifiant unique partagé entre services (ex. id utilisateur) |
| **ACID** | Transaction fiable : tout réussit ou tout annule (PostgreSQL) |
| **Collection Mongo** | Équivalent d’une table, mais pour documents JSON |
| **WebSocket** | Connexion temps réel (messages, notifications) |
| **Healthcheck** | Ping automatique pour savoir si un service est prêt |
| **CORS** | Règle navigateur : quels sites peuvent appeler l’API |
| **Soft delete** | On marque supprimé sans effacer vraiment la ligne |
| **Guard (Angular)** | Bloque une page si pas connecté ou pas le bon rôle |

---

## Fiche mémo — 30 secondes chrono

> **DANEBCYS** = marketplace microservices. **Un seul point d’entrée** : Auth (3001). **SQL** pour l’identité, le catalogue source et les commandes. **MongoDB** pour recherche, favoris, messages, notifications, tickets. **8 services** après fusion raisonnée par domaine. Le **frontend Angular** ne connaît que `/api/v1`. La **sécurité** : JWT, pepper externe, PoW, clé inter-services. On peut **expliquer et justifier** chaque choix — le code seul ne suffit pas.

### Ports à retenir (répéter 3 fois avant l’oral)

```
4200 = Angular   |   3001 = Auth (SEULE API publique)
3002 = Users     |   3004 = Products   |   3005 = Orders
3006 = Communication (+ WebSocket)   |   3007 = Assistance
3098 = pepper (INTERNE)   |   5432 = Postgres   |   27017 = Mongo
```

### Checklist la veille de la soutenance

- [ ] `docker compose up` → tous les healthchecks verts
- [ ] `curl http://localhost:3001/health` OK
- [ ] Frontend `localhost:4200` charge la page d’accueil
- [ ] Ouvrir `public.routes.js` et `docker-compose.yml` dans l’IDE (accès rapide)
- [ ] Relire cette fiche + tableau A (redirections)
- [ ] Préparer un compte démo : acheteur, vendeur, admin (si existants)
- [ ] `node scripts/audit-env.js` sans erreur

### 3 flux à savoir réciter les yeux fermés

1. **Recherche** : Front → 3001 → Products → Mongo `products_index`  
2. **Commande** : Front → 3001 → Orders → Products (stock) → Communication (notif)  
3. **Login** : PoW → pepper → JWT + session SQL

---

## Liens utiles dans le repo

| Fichier | Contenu |
|---------|---------|
| [README.md](../README.md) | Ports, démarrage Docker, fusions |
| [documentation.md](../documentation.md) | Doc technique complète |
| [cahier-d-api.md](../cahier-d-api.md) | Toutes les routes API |
| [MCD-DANEBCYS.md](./MCD-DANEBCYS.md) | Modèle de données SQL + Mongo |
| [docker-compose.yml](../docker-compose.yml) | Services, ports, variables d’env |

---

*Dernière mise à jour : juin 2026 — aligné sur l’architecture 8 microservices.*

DOCUMENTATION TECHNIQUE — PLATEFORME 
DANEBCYS 
Documentation globale du projet : architecture microservices, choix techniques, justification de chaque décision, difficultés rencontrées et solutions. Chaque microservice est explicitement détaillé. 
Version : 1.0 Projet : Plateforme de vente en ligne (marketplace) — Architecture microservices Date : 2026 
 
Table des matières 
1.	Introduction et objectifs 
2.	Architecture globale 
3.	Choix techniques et justifications 
4.	Microservices détaillés 
5.	Difficultés rencontrées et solutions 
6.	Guide de démarrage et références 
7.	Mise à jour produits backend-only et rôles (2026-03) 
8.	Client Angular marketplace, secrets et cohérence vendeur (2026-03) 
 
1. INTRODUCTION ET OBJECTIFS 
1.1 Contexte du projet 
DANEBCYS est une plateforme de vente en ligne de type marketplace développée en architecture microservices. Le projet vise à permettre aux vendeurs de publier des annonces, aux acheteurs de rechercher et commander des produits, et à l'équipe de gérer l'ensemble via des outils d'administration. 
 
 
1.2 Objectifs fonctionnels 
 
Domaine 	Objectifs 
Authentification 	Inscription, connexion sécurisée, vérification email/téléphone, reset mot de passe 
Utilisateurs 	Profils, adresses, favoris, notifications, abonnements, commandes 
Recherche 	Recherche full-text, filtres, autocomplétion, tendances 
Produits 	CRUD annonces, catégories, avis clients 
Commandes 	Panier, création commande, paiement, retours 
Messagerie 	Fils de discussion acheteur/vendeur ; le parcours « fiche produit → chat vendeur » a été retiré du client Angular (la messagerie reste disponible ailleurs dans l’app lorsque le parcours y est branché) 
Assistance 	Chatbot, tickets support, réponses par email 
Abonnements 	Demande par l'utilisateur, validation admin, durée 1 mois 
Administration 	Gestion utilisateurs, rôles, abonnements, tickets 
 
1.3 Stack technique 
 
Composant 	Technologie 
Runtime 	Node.js (v18+) 
Framework 	Express.js 
Bases de données 	PostgreSQL (Auth, Users, Products, Orders), MongoDB (Search, 
Favorites, Notifications, Assistance, Subscriptions, Messaging) 
Authentification 	JWT maison, scrypt + pepper externe, Proof of Work 
Communication interservices 	HTTP natif (module http/https), header X-Service-Key 
Email 	Nodemailer (Gmail) 
SMS 	Stub en dev, Twilio en production mais retiré  
 
 
 
 
 
 
 
2. ARCHITECTURE GLOBALE 
2.1 Carte des microservices 
 
                      ┌─────────────────────┐ 
                      │    Auth-service     │  (3001) 
                      │   Entrée publique   │ 
                      │  CORS, proxy, auth  │ 
                      └──────────┬──────────┘ 
                                 │ 
         ┌───────────────────────┼─────────────────────────────────────┐ 
         │                       │                                     │ 
         ▼                       ▼                                     ▼ 
┌─────────────────┐    ┌──────────────────┐                 ┌─────────────────┐ 
│ Users-service   │    │ Products-service │                 │ Search-service  │ 
│ (3002)          │    │ (3004)           │                 │ (3003)          │ 
│ BFF, proxy      │    │ PostgreSQL       │                 │ MongoDB         │ 
└────────┬────────┘    └────────┬─────────┘                 └────────┬────────┘ 
         │                     │ index                               │ 
         │ proxy               ▼                                     │ 
         │            ┌─────────────────┐                            │ 
         │            │ Orders-service  │                            │ 
         │            │ (3005)          │                            │ 
         │            │ Cart, commandes │                            │ 
         │            └─────────────────┘                            │ 
         │                                                           │ 
         ├──► Favorites (3009)     Messaging (3006)                  │ 
         ├──► Notifications (3010)                                   │ 
         ├──► Subscriptions (3008)                                   │ 
         │                                                           │ 
         │            ┌─────────────────┐                            │ 
         │            │ Assistance      │                            │ 
         │            │ (3007)          │                            │ 
         │            │ Chatbot, tickets│                            │ 
         │            └─────────────────┘                            │ 
         │                                                           │ 
         ▼                                                           │ 
┌─────────────────────┐                                              │ 
│   Auth-service      │  (3001) PostgreSQL                           │ 
│   JWT, PoW, users   │◄─────────────────────────────────────────────┘ 
└──────────┬──────────┘ 
           │ validate-token, users, blacklist 
           ▼ 
┌─────────────────────┐ 
│   pepper-primary    │  (3098) 
└─────────────────────┘ 
 
2.2 Répartition des données 
 
Service 	Base 	Collections/Tables 	Description 
Auth 	PostgreSQL 	users, roles, sessions, token_blacklist, email_verifications, password_resets, phone_verifications 	Comptes, tokens, vérifications, révocation 
Users 	PostgreSQL 	addresses 	Adresses de livraison 
(profil via Auth) 
Products 	PostgreSQL 	products, categories, reviews, ads_promotions 	Annonces, catégories, avis 
Orders 	PostgreSQL 	cart_items, orders, order_items, payments 	Panier, commandes, paiements 
Search 	MongoDB 	products_index 	Index de recherche 
(alimenté par Products) 
Favorites 	MongoDB 	favorites 	Favoris user_id + ad_id 
Notifications 	MongoDB 	notifications 	Notifications in-app 
Assistance 	MongoDB 	tickets, admin_logs 	Tickets support, logs admin 
Subscriptions 	MongoDB 	subscriptions 	Demandes abonnements 
(pending, active, expired, rejected) 
Messaging 	MongoDB 	messages 	Messages entre utilisateurs 
 
2.3 Users-service : rôle de BFF (Backend for Frontend) 
Le Users-service agit comme point d'entrée principal pour les données utilisateur derrière Auth-service (entrée API). Il fait proxy vers : 
•	Favorites-service : favoris 
•	Notifications-service : notifications 
•	Subscriptions-service : abonnements 
•	Orders-service : commandes 
Choix : Le frontend peut appeler un seul service (/api/v1/users/...) pour la majorité des fonctionnalités utilisateur, au lieu de connaître tous les ports et chemins. Cela simplifie l'intégration et permet une évolution des services backend sans impacter le frontend. 

2.4 Auth-service : point d'entrée sécurité et proxy API
Auth-service devient l'unique entrée publique des APIs. Son rôle est de :
•	Centraliser CORS, headers de sécurité et rate limiting HTTP
•	Proxyfier les routes publiques vers les microservices backend
•	Bloquer tout accès client aux routes /internal/*
•	Valider les access tokens via Auth-service (/internal/validate-token)
•	Propager l'identité utilisateur validée via des headers internes (X-User-Id, X-User-Role, X-User-Email)
Choix : la sécurité transversale n'est plus dispersée dans le frontend ou dans un pseudo-BFF unique. Auth-service permet d'avoir un seul point de contrôle pour les accès externes, tout en conservant les appels inter-services protégés par X-Service-Key.
 
3. CHOIX TECHNIQUES ET JUSTIFICATIONS 
3.1 Authentification : JWT maison (sans librairie) 
Choix : Implémentation manuelle de JWT (HMAC-SHA256, Base64URL) au lieu de jsonwebtoken ou Passport. 
Justification : 
•	Contrôle total sur la signature et la vérification 
•	Pas de dépendance externe pour un composant critique 
•	Alignement avec une approche « zéro librairie d'auth externe » 
Inconvénient : Maintenance manuelle, pas de support des algorithmes avancés (RS256, etc.). 
 
3.2 Pepper externe (microservice pepper-primary) 
Choix : Le hash du mot de passe utilise un pepper obtenu via le microservice pepper-primary (port 3098). Le secret n'est jamais stocké dans Auth-service ni dans PostgreSQL. 
Justification : 
•	Le pepper n'est jamais stocké dans le code ou la base Auth 
•	En cas de compromission de la base Auth, les mots de passe restent protégés 
•	Séparation des secrets (pepper ≠ base Auth) 
Évolution : nous avions d'abord implémenté un double pepper (pepper-primary + pepper-service combinés HMAC-SHA256) pour illustrer le compartimentage ; retiré en 2026-06 car, dans notre déploiement Docker (un seul `.env.docker`), le 2ᵉ service n'apportait pas d'isolation réelle. 
Difficulté : Dépendance à pepper-primary au démarrage. Si le service est down, l'auth peut échouer. 
 
3.3 Proof of Work (PoW) sur signup/login 
Choix : Les routes sensibles (signup, login, forgot-password, reset-password) exigent la résolution d'un challenge PoW avant envoi. 
Justification : 
•	Limitation des attaques par force brute et bots 
•	Le client doit calculer un nonce tel que SHA256(challenge + nonce) commence par N zéros 
•	Coût calcul côté client, gratuit côté serveur 
 
3.4 PostgreSQL + MongoDB (bases hybrides) 
Choix : PostgreSQL pour les données transactionnelles (users, commandes, produits), MongoDB pour les données documentaires et l'indexation. 
Justification : 
•	PostgreSQL : ACID, relations, contraintes, requêtes SQL complexes 
•	MongoDB : flexibilité schéma, index full-text, agrégations, scalabilité horizontale pour la recherche 
Difficulté : Deux stacks à maintenir, pas de transactions distribuées entre les deux. 
 
3.5 Search-service : index séparé des produits 
Choix : Les produits sont stockés dans Products-service (PostgreSQL) et indexés dans Searchservice (MongoDB). La recherche ne lit jamais PostgreSQL directement. 
Justification : 
•	Découplage : la recherche peut évoluer (filtres, tri, full-text) sans toucher Products 
•	Performance : MongoDB optimisé pour les requêtes de recherche 
•	Pas d'Elasticsearch : solution légère, index poussé par Products au lieu d'un crawl 
 
3.6 Communication inter-services : HTTP natif 
Choix : Utilisation du module http/https de Node.js, sans Axios ni node-fetch. 
Justification : 
•	Pas de dépendance externe pour les appels HTTP 
•	Contrôle fin sur les timeouts, headers, erreurs 
Inconvénient : Code plus verbeux (Promises manuelles, parsing JSON). 
 
3.7 Authentification inter-services : X-Service-Key 
Choix : Les routes internes (/internal/*) sont protégées par un header X-Service-Key comparé à INTER_SERVICE_KEY (parfois via SHA-256 + timingSafeEqual). 
Justification : 
•	Les routes internes ne sont pas exposées au public 
•	Seuls les services connaissant la clé peuvent appeler 
•	Évite les appels non autorisés entre microservices 
 
3.8 Abonnements : flux demande → validation admin 
Choix : L'utilisateur demande un abonnement (POST). Un admin valide ou refuse. En cas de validation : début = jour de validation, durée = 1 mois. En cas de refus : retour au niveau premium initial. 
Justification : 
•	Contrôle humain sur les abonnements (évite les abus) 
•	Dates fixes : pas de saisie manuelle par l'admin 
•	Notifications automatiques 2 j et 1 j avant échéance 
•	À l'expiration : passage à none, l'utilisateur peut redemander 
 
3.9 Chatbot : JSON sans IA externe 
Choix : Le chatbot d'assistance est basé sur un fichier chatbot-topics.json (catégories, sujets, réponses). Flux type Telegram : boutons successifs (catégorie → sujet → Oui/Non). 
Justification : 
•	Pas de coût API (DeepSeek, Gemini, etc.) 
•	Réponses maîtrisées et prévisibles 
•	Maintenance simple : éditer le JSON 
•	Si « Non » ou « pas répertorié » : redirection vers formulaire de ticket 
Évolution : Initialement prévu avec DeepSeek puis Gemini ; remplacé par JSON pour simplicité et coût nul. 
 
3.10 Tickets assistance : réponses par email uniquement 
Choix : Pas de réponse in-app par un agent. Les réponses se font par email (Nodemailer). L'admin peut uniquement changer le statut (open, in_progress, resolved, closed). Justification : 
•	Simplification du flux : pas de messagerie bidirectionnelle dans l'app 
•	L'email reste le canal officiel de support 
•	Réduction des actions admin (pas d'assignation, pas de réponse agent in-app) 
 
3.11 Gestion des erreurs : classes vs factory functions 
Choix : Utiliser des classes (extends Error) pour les erreurs, pas des factory functions. 
Justification : L'opérateur instanceof nécessite que le constructeur ait un prototype valide. Les arrow functions n'ont pas de prototype, ce qui provoque l'erreur « Function has non-object prototype 'undefined' in instanceof check ». 
 
3.12 Messages et notifications en temps réel (WebSocket) 
Choix : WebSocket pour la messagerie et les notifications, afin d'éviter le rechargement de page pour voir les nouveaux messages. 
Justification : 
•	Messagerie : Quand un client envoie un message au vendeur (ou inversement), le destinataire reçoit immédiatement un événement new_message sur sa connexion WebSocket. 
•	Notifications : Quand un service crée une notification (ex. abonnement expirant), l'utilisateur reçoit immédiatement new_notification sur sa connexion WebSocket. 
•	Authentification : Connexion via ws://host:port/ws?token=ACCESS_TOKEN. Le serveur valide le token avant d'accepter l'upgrade. 
Implémentation : Bibliothèque ws, connexion sur le même serveur HTTP que l'API REST. Map userId -> Set<WebSocket> pour diffuser aux bons utilisateurs. 
L'autorisation navigateur (« Autoriser les notifications ») : Gérée côté frontend avec 
Notification.requestPermission(). Le backend diffuse toujours via WebSocket ; le frontend décide d'afficher ou non une notification navigateur selon la permission. 

3.13 Entrée API sécurisée dans Auth-service + blacklist persistante des access tokens
Choix : Centraliser les routes publiques dans Auth-service et compléter Auth-service avec une révocation persistante des access tokens.
Justification :
•	La validation JWT est centralisée à l'entrée, ce qui réduit l'exposition directe des microservices
•	Les routes internes (/internal/*) ne doivent jamais être atteignables depuis Internet
•	Une blacklist persistante permet d'invalider immédiatement un access token sur logout
•	Le couple jti + token_version couvre à la fois la révocation ciblée (logout) et la révocation globale (reset mot de passe, réutilisation de refresh token)
Implémentation :
•	Auth-service valide directement les access tokens (et continue d'exposer /internal/validate-token pour les appels inter-services)
•	Chaque access token contient désormais un jti et une version (ver)
•	Auth-service stocke les jti révoqués dans token_blacklist avec expires_at
•	Auth-service compare aussi ver avec users.token_version
•	En cas de resetPassword ou de réutilisation de refresh token, token_version est incrémenté, ce qui invalide tous les anciens access tokens sans avoir à tous les lister
Variables d'environnement Auth-service (entrée API) :
•	PORT : port public de l'API (3001 par défaut)
•	AUTH_SERVICE_URL, USERS_SERVICE_URL, SEARCH_SERVICE_URL, PRODUCTS_SERVICE_URL, ORDERS_SERVICE_URL
•	MESSAGING_SERVICE_URL, ASSISTANCE_SERVICE_URL, SUBSCRIPTIONS_SERVICE_URL, FAVORITES_SERVICE_URL, NOTIFICATIONS_SERVICE_URL
•	INTER_SERVICE_KEY : clé utilisée pour appeler /internal/validate-token
•	CORS_ORIGINS : allowlist des origines front
•	PROXY_TIMEOUT_MS, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_REQUESTS, AUTH_RATE_LIMIT_WINDOW_MS, AUTH_RATE_LIMIT_MAX_REQUESTS
 
4. MICROSERVICES DETAILLES 
4.0 Service pepper (pepper-primary) 
Vue d'ensemble 
pepper-primary (port 3098) est un microservice léger qui expose un pepper (secret) utilisé pour le hashage des mots de passe. Le pepper n'est jamais stocké dans Auth-service : il est récupéré à la volée lors du signup et du login. 
Service 	Port 	Rôle 
pepper-primary 	3098 	Pepper externe (PEPPER_VALUE) 
 
Architecture 
Serveur HTTP minimal (module http natif, sans Express) : 
pepper-primary/ 
├── server.js      # Point d'entrée unique 
├── .env           # PORT, SERVICE_KEY, PEPPER_VALUE 
└── package.json   # dotenv uniquement 
Routes 
Méthode 	Route 	Protection 	Description 
GET 	/pepper 	X-Service-Key 	Retourne { pepper: "..." } 
GET 	/health 	Aucune 	Health check 
Sécurité 
•	X-Service-Key : Requis pour /pepper. Comparaison via timingSafeEqual sur les hash SHA-256 des clés (évite les attaques par timing). 
•	PEPPER_VALUE : Secret stocké uniquement dans .env de pepper-primary. 
Jamais dans Auth-service. 
Usage (Auth-service) 
Auth-service récupère le pepper via GET /pepper puis : scrypt(password + pepper, salt). 
Variables d'environnement 
Variable 	Description 
PORT 	3098 
SERVICE_KEY 	Clé partagée avec Auth-service (pour X-Service-Key) 
PEPPER_VALUE 	Secret pepper (chaîne aléatoire longue) 
Difficulté : dépendance au démarrage 
Problème : Auth-service démarre et appelle pepper-primary pour signup/login. Si pepper-primary est down, l'authentification échoue. 
Mitigation : S'assurer que pepper-primary est démarré avant Auth-service (healthcheck Docker). 

4.0 bis Auth-service en mode proxy API (port 3001)
Vue d'ensemble
Fonctionnalité 	Description
Entrée publique unique 	Toutes les routes /api/v1/* passent par Auth-service
Validation JWT 	Validation locale dans Auth-service (token + blacklist + token_version)
Filtrage sécurité 	Bloque /internal/*, nettoie les headers sensibles, applique helmet et CORS
Rate limiting 	Limites globales et renforcées sur /api/v1/auth/*
Proxy HTTP 	Forward des requêtes vers les microservices via http/https natifs
Routes principales
Méthode 	Route 	Description
* 	/api/v1/auth/* 	Proxy vers Auth-service avec règles publiques/privées
* 	/api/v1/users/* 	Proxy vers Users-service
* 	/api/v1/products/* 	Proxy vers Products-service
* 	/api/v1/search/* 	Proxy vers Search-service
* 	/api/v1/cart/* 	Proxy vers Orders-service (panier)
* 	/api/v1/orders/* 	Proxy vers Orders-service
* 	/api/v1/messages/* 	Proxy vers Messaging-service
* 	/api/v1/assistance/* 	Proxy vers Assistance-service
* 	/api/v1/subscriptions/* 	Proxy vers Subscriptions-service
* 	/api/v1/favorites/* 	Proxy vers Favorites-service
* 	/api/v1/notifications/* 	Proxy vers Notifications-service
GET 	/health 	Health check API publique
 
4.1 Auth-service (port 3001) 
Vue d'ensemble 
Fonctionnalité 	Technologie 
Hash mot de passe 	crypto.scrypt (N=16384, r=8, p=1) 
Pepper 	Pepper externe via microservice pepper-primary 
JWT 	Maison (HMAC-SHA256, Base64URL) 
Refresh tokens 	Rotation avec détection de réutilisation 
Proof of Work 	SHA-256, difficulté dynamique 
Email 	Nodemailer (Gmail) 
SMS 	Stub dev (Twilio en production) 
Architecture 
Auth-service/ 
├── src/ 
│   ├── config/         # database.js, env.js 
│   ├── controllers/    # auth.controller.js 
│   ├── middlewares/    # auth, pow, rateLimiter, serviceAuth 
│   ├── routes/        # auth.routes, internal.routes 
│   ├── services/      # auth, token, pepper, mail 
│   └── utils/          # hash, jwt, errors ├── init.sql 
├── public/             # Interface de test 
└── server.js 
Schéma PostgreSQL 
 
Table 	Description 
roles 	user, vendeur, assistance, admin 
users 	Comptes (UUID PK, soft delete, premium_level, token_version) 
sessions 	Refresh tokens hashés, fingerprint, IP 
token_blacklist 	Blacklist persistante des access tokens révoqués (jti, expires_at) 
email_verifications 	Codes 6 chiffres, expire 15 min 
password_resets 	Codes reset mot de passe 
phone_verifications 	Codes SMS 
Routes API 
Méthode 	Route 	Protection 	Description 
GET 	/pow-challenge 	IP rate limit 	Obtenir challenge PoW 
POST 	/signup 	PoW 	Inscription 
POST 	/login 	PoW 	Connexion 
POST 	/forgot-password 	PoW 	Demande reset 
POST 	/reset-password 	PoW 	Reset mot de passe 
POST 	/refresh 	Token rate limit 	Rafraîchir tokens 
POST 	/logout 	Auth 	Déconnexion 
GET 	/me 	Auth 	Profil connecté 
POST 	/verify-email 	Auth 	Vérifier email 
POST 	/send-phone-code 	Auth 	Envoyer code SMS 
POST 	/verify-phone 	Auth 	Vérifier téléphone 
Routes internes (X-Service-Key) 
Route 	Description 
POST /internal/validate-token 	Valider un access token (signature, blacklist, token_version, user actif) 
GET /internal/users 	Lister users (pagination, filtres) 
GET /internal/users/:id 	Détail user 
PUT /internal/users/:id 	Modifier profil 
PUT /internal/users/:id/role 	Modifier rôle 
PUT /internal/users/:id/premium 	Modifier premium 
DELETE /internal/users/:id 	Soft delete 
PUT /internal/users/:id/restore 	Restaurer 
GET /internal/roles 	Liste des rôles 
Refresh Token Rotation 
1.	Le client envoie POST /refresh avec l'ancien refreshToken. 
2.	Le service vérifie le hash du token en base (sessions). 
3.	Si valide → crée un nouveau accessToken + refreshToken, supprime l'ancien. 
4.	Si réutilisation détectée (token déjà utilisé) → révoque toutes les sessions de l'utilisateur et incrémente token_version (protection contre le vol de token). 
Révocation des access tokens
•	Logout : blacklist du jti du token courant + révocation du refresh token
•	Reset password : suppression des refresh tokens + incrémentation de token_version
•	Token reuse detection : suppression des refresh tokens + incrémentation de token_version
•	Validation interne : un access token est accepté uniquement si sa signature est valide, son jti n'est pas blacklisté et son ver correspond à users.token_version
Rate limiting Auth 
Limiter 	Clé 	Fenêtre 	Max 
tokenLimiter 	user:{id} 	15 min 	100 
preAuthTokenLimiter 	JWT payload 	15 min 	100 
challengeLimiter 	ip:{ip} 	1 min 	30 
 
4.2 Users-service (port 3002) 
Vue d'ensemble 
Fonctionnalité 	Stockage 	Description 
Profils 	Auth (proxy) 	Lecture/écriture via API interne 
Adresses 	PostgreSQL 	CRUD, adresse par défaut unique 
Favoris 	Favorites (proxy) 	Proxy vers Favorites-service 
Notifications 	Notifications (proxy) 	Proxy vers Notifications-service 
Commandes 	Orders (proxy) 	GET /me/orders — paiements/commandes (voir 4.5.1) 
Abonnements 	Subscriptions (proxy) 	Demande + validation admin 
Méthodes de paiement 	— 	Non stockées ; saisie à chaque commande (Orders) 
Architecture 
Users-service/ 
├── src/ 
│   ├── controllers/    # profile, address, favorite, admin 
│   ├── services/       # authClient, ordersClient, favoritesProxy, 
│   │                   # notificationsProxy, subscriptionsProxy, 
│   │                   # profile, address 
│   └── routes/         # user, admin, internal 
├── init.sql            # Table addresses 
└── public/ 
Routes utilisateur (/api/v1/users) 
Méthode 	Route 	Description 
GET 	/me 	Profil complet 
PUT 	/me 	Modifier profil 
DELETE 	/me 	Supprimer compte 
GET 	/me/orders 	Mes commandes 
GET 	/me/notifications 	Mes notifications 
GET 	/me/notifications/unread 	Nombre non lues 
PUT 	/me/notifications/read-all 	Tout marquer lu 
PUT 	/me/notifications/:id/read 	Marquer une lue 
GET 	/me/subscription 	Mon abonnement 
POST 	/me/subscription 	Demander un abonnement 
GET 	/me/addresses 	Mes adresses 
POST 	/me/addresses 	Ajouter adresse 
GET 	/me/addresses/:id 	Détail adresse 
PUT 	/me/addresses/:id 	Modifier 
DELETE 	/me/addresses/:id 	Supprimer 
PUT 	/me/addresses/:id/default 	Définir par défaut 
GET 	/me/favorites 	Mes favoris 
GET 	/me/favorites/count 	Nombre favoris 
GET 	/me/favorites/:adId/check 	Vérifier favori 
POST 	/me/favorites/:adId 	Ajouter favori 
DELETE 	/me/favorites/:adId 	Retirer favori 
GET 	/:id 	Profil public 
Routes admin (/api/v1/users/admin) 
Méthode 	Route 	Description 
GET 	/roles 	Liste des rôles 
GET 	/users 	Liste utilisateurs 
GET 	/users/:id 	Détail utilisateur 
PUT 	/users/:id/role 	Modifier rôle 
DELETE 	/users/:id 	Soft delete 
PUT 	/users/:id/restore 	Restaurer 
GET 	/subscriptions/pending 	Demandes abonnements 
PUT 	/subscriptions/:id/approve 	Valider (1 mois) 
PUT 	/subscriptions/:id/reject 	Refuser 
 
4.3 Search-service (port 3003) 
Vue d'ensemble 
Fonctionnalité 	Technologie 
Recherche 	MongoDB regex (non-strict) 
Filtres 	Prix, ville, catégorie, seller 
Autocomplétion 	Titre, ville, catégorie 
Tendances 	Tri par views_count 
Indexation 	API interne (Products pousse) 
Schéma MongoDB (products_index) 
Champ 	Type 	Description 
product_id 	String 	ID produit 
title, description 	String 	Contenu 
price, stock 	Number 	Données produit 
city, country 	String 	Localisation 
category_id, category_name 	String 	Catégorie 
seller_id, seller_name 	String 	Vendeur 
views_count 	Number 	Compteur vues 
deleted 	Boolean 	Soft delete 
Routes API 
Méthode 	Route 	Description 
GET 	/ 	Recherche (q, filtres, tri, page) 
GET 	/suggestions 	Autocomplétion titres 
GET 	/suggestions/cities 	Autocomplétion villes 
GET 	/suggestions/categories 	Autocomplétion catégories 
GET 	/categories 	Catégories avec compteurs 
GET 	/categories/tree 	Arbre des 14 catégories 
GET 	/trending 	Produits les plus vus 
GET 	/product/:id 	Détail produit (+ incrémente vues) 
Routes internes 
Méthode 	Route 	Description 
POST 	/internal/index 	Indexer un produit 
POST 	/internal/index/bulk 	Indexation en masse 
PUT 	/internal/index/:id 	Mettre à jour 
DELETE 	/internal/index/:id 	Supprimer de l'index 
POST 	/internal/index/:id/view 	Incrémenter vues 
 
4.4 Products-service (port 3004) 
Vue d'ensemble 
Fonctionnalité 	Description 
CRUD produits 	Création, modification, suppression (soft delete) 
Catégories 	Arbre hiérarchique (14 parentes + sous-catégories) 
Avis 	Note 1-5, 1 par user/produit 
Détail 	Moyenne avis + 10 derniers avis, enrichis avec userName 
Schéma PostgreSQL 
Table 	Description 
categories 	Catégories hiérarchiques 
products 	Annonces (seller_id, category_id, price, stock, etc.) 
reviews 	Avis (product_id, user_id, rating, comment) 
ads_promotions 	Promotions 
Routes API 
Méthode 	Route 		Auth 	Description 
GET 	/:id 	Non 		Détail produit 
GET 	/categories 	Non 		Arbre catégories 
GET 	/seller/:sellerId 	Non 	Produits vendeur 
GET 	/:id/reviews 	Non 	Avis paginés 
GET 	/me 	Oui (vendeur) 	Mes annonces 
POST 	/ 	Oui (vendeur) 	Créer produit 
PUT 	/:id 	Oui (propriétaire) 	Modifier 
DELETE 	/:id 	Oui (propriétaire) 	Supprimer 
POST 	/:id/reviews 	Oui 	Ajouter avis 
Communication inter-services 
•	Auth-service : validation token, infos utilisateur 
•	Search-service : indexation à la création/mise à jour 
•	Users-service : vérifier si produit en favori (internal) 
 
4.5 Orders-service (port 3005) 
Vue d'ensemble 
Fonctionnalité 	Description 
Panier 	Add, list, update, remove 
Commandes 	Create, list, pay (soumission carte → validation admin) 
Paiement 	Soumission carte (pending_approval), validation admin (approve/reject), facture QR/email 
Frais livraison 	Gratuit ≥50€, sinon 4.99€ 

Schéma PostgreSQL 

Table 	Description 
cart_items 	Panier (user_id, product_id, quantity, price_at_add, product_title) 
orders 	Commandes (user_id, user_email, total_amount, status, payment_status) 
order_items 	Lignes de commande (order_id, product_id, product_title, price_at_add, quantity) 
payments 	Paiements (order_id, status, card_last4, card_holder, invoice_number, invoice_qr_data) 
Routes API 
Méthode 	Route 	Auth 	Description 
POST 	/api/v1/cart/add 	Oui 	Ajouter au panier 
GET 	/api/v1/cart 	Oui 	Voir le panier 
PUT 	/api/v1/cart/:itemId 	Oui 	Modifier quantité 
DELETE 	/api/v1/cart/:itemId 	Oui 	Retirer 
POST 	/api/v1/orders 	Oui 	Créer commande (depuis panier) 
GET 	/api/v1/orders 	Oui 	Liste commandes utilisateur 
POST 	/api/v1/orders/:id/pay 	Oui 	Soumettre paiement carte (cardNumber, expiryMonth, expiryYear, cvv, holderName) → pending_approval 
GET 	/api/v1/orders/admin/pending-payments 	Admin 	Liste paiements en attente 
PUT 	/api/v1/orders/:id/payment/approve 	Admin 	Valider paiement (facture + email) 
PUT 	/api/v1/orders/:id/payment/reject 	Admin 	Refuser paiement 
Routes internes (X-Service-Key) 
Méthode 	Route 	Description 
GET 	/internal/orders/user/:userId 	Commandes d'un utilisateur 
GET 	/internal/orders/:id 	Détail commande (avec items et payment) 
GET 	/internal/orders/top-products?limit=20 	Agrégation ventes payées par produit 
Transitions de statut 

pending → paid, cancelled paid → shipped, cancelled shipped → delivered, returned delivered → returned 

4.5.1 Vos paiements — Endpoints (méthodes de paiement + paiements effectués) 

La section « Vos paiements » du compte utilisateur (account.cards.payments) affiche les transactions et méthodes de paiement. 

Méthodes de paiement stockées 
•	Aucun endpoint dédié. Les méthodes de paiement ne sont pas persistées pour réutilisation. 
•	À chaque commande, l'utilisateur saisit les informations carte (cardNumber, expiryMonth, expiryYear, cvv, holderName) via POST /api/v1/orders/:id/pay. 
•	Seuls card_last4 et card_holder sont stockés dans la table payments (masqués pour affichage). 

Paiements effectués (historique des transactions) 
•	Via Users-service (recommandé, entrée Auth) : GET /api/v1/users/me/orders 
  - Proxy vers Orders-service GET /internal/orders/user/:userId 
  - Réponse : { orders: [{ id, user_id, total_amount, status, payment_status, created_at, ... }] } 
  - Chaque commande inclut payment_status (pending, pending_approval, paid, rejected). 
•	Via Orders-service (direct) : GET /api/v1/orders 
  - Réponse : { orders: [{ id, total_amount, status, created_at }] } où status = payment_status. 
•	Détail d'une commande (avec infos paiement masquées) : 
  - Users-service : pas d'endpoint direct pour une commande. 
  - Orders-service : GET /api/v1/orders/:id (non exposé via Users). 
  - Interne : GET /internal/orders/:id retourne order + items + payment (card_last4, card_holder, invoice_number, etc.). 

Résumé pour le frontend « Vos paiements » 
| Donnée | Endpoint | Service |
|--------|----------|---------|
| Liste des paiements/commandes | GET /api/v1/users/me/orders | Users (proxy Orders) |
| Détail commande + payment | GET /internal/orders/:id | Orders (interne uniquement) |
| Méthodes de paiement sauvegardées | — | Non implémenté |

4.6 Messaging-service (port 3006)
Vue d'ensemble 
Fonctionnalité 	Description 
Fils de discussion 	Liés à une annonce (thread_code) 
Inbox 	Boîte de réception avec dernier message 
Envoi 	Détermination automatique destinataire (vendeur ou acheteur) 
Temps réel 	WebSocket pour réception instantanée des messages (sans rechargement) 
WebSocket temps réel 
Le client se connecte à ws://host:3006/ws?token=ACCESS_TOKEN. À chaque nouveau message envoyé (POST /:adId), le destinataire reçoit immédiatement un événement via WebSocket : 
{ "type": "new_message", "message": { "messageId", "ad_id", "thread_code", 
"sender_id", "receiver_id", "content", "is_read", "created_at" } } 
Authentification : Le token (access token JWT) est passé en query param. Le serveur valide via Auth-service avant d'accepter la connexion. 
Schéma MongoDB (messages) 
Champ 	Type 	Description 
ad_id 	String 	ID annonce 
thread_code 	String 	Identifiant fil (ad_id_sortedUserIds) 
sender_id, receiver_id 	String 	UUID 
content 	String 	Contenu 
is_read 	Boolean 	Lu ou non 
deleted 	Boolean 	Soft delete 
Routes API 
Méthode 	Route 	Description 
GET 	/inbox 	Boîte de réception 
GET 	/unread/count 	Nombre non lus 
GET 	/thread/:threadCode 	Messages d'un fil 
GET 	/:adId 	Messages d'une annonce 
POST 	/:adId 	Envoyer message 
PUT 	/:messageId/read 	Marquer lu 
 
4.7 Assistance-service (port 3007) 
Vue d'ensemble 
Fonctionnalité 	Description 
Chatbot 	Flux boutons (catégories → sujets → Oui/Non) 
Tickets 	Création, liste, détail 
Réponses 	Par email uniquement (Nodemailer) 
Admin 	Liste tickets, changement statut, logs 
Schéma MongoDB 
Collection 	Description 
tickets 	ticket_id, user_id, subject, status, messages 
admin_logs 	user_id, action, details, timestamp 
Fichier chatbot-topics.json 
Structure : { greeting, notListedLabel, categories: [{ id, label, message, topics: [{ id, label, answer }] }] } Routes API 
Méthode 	Route 	Auth 	Description 
GET 	/chat/start 	Non 	Démarrer chat 
POST 	/chat 	Non 	Répondre (step, categoryId, topicId, satisfied) 
GET 	/tickets 	Oui 	Mes tickets 
POST 	/tickets 	Oui 	Créer ticket 
GET 	/tickets/:ticketId 	Oui 	Détail 
GET 	/admin/tickets 	Admin 	Tous les tickets 
PUT 	/admin/tickets/:ticketId/status 	Admin 	Changer statut 
GET 	/admin/logs 	Admin 	Logs 
POST 	/admin/logs 	Admin 	Créer log 
 
4.8 Subscriptions-service (port 3008) 
Vue d'ensemble 
Fonctionnalité 	Description 
Demande 	Utilisateur demande (premium, premium_avancee, etudiant) 
Validation 	Admin valide (1 mois) ou refuse 
Refus 	Retour au niveau premium initial 
Expiration 	Passage à none, notification, possibilité de redemander 
Notifications 	2 j et 1 j avant échéance 
Schéma MongoDB (subscriptions) 
Champ 	Type 	Description 
user_id 	String 	UUID utilisateur 
premium_level 	String 	Niveau demandé 
previous_premium_level 	String 	Niveau avant demande (pour restauration refus) 
status 	String 	pending, active, expired, rejected 
start_date, end_date 	Date 	Dates (remplies à la validation) 
notified_2d, notified_1d 	Boolean 	Notifications envoyées 
Job quotidien 
•	Vérification des abonnements actifs 
•	Si end_date dépassée → expire (Auth premium = none, notification) 
•	Si 2 jours avant → notification « expire dans 2 jours » 
•	Si 1 jour avant → notification « expire demain » 
Routes API 
Méthode 		Route 	Auth 	Description 
GET 	/me 		Oui 	Mon abonnement 
POST 	/ 	Oui 	Demander abonnement 
GET 	/admin/pending 	Admin 	Demandes en attente 
PUT 	/admin/:id/approve 	Admin 	Valider (1 mois) 
PUT 	/admin/:id/reject 	Admin 	Refuser 
 
4.9 Favorites-service (port 3009) 
Vue d'ensemble 
Fonctionnalité 	Description 
Liste 	Favoris paginés 
Count 	Nombre total 
Check 	Vérifier si produit en favori 
Add/Remove 	Ajouter ou retirer 
Schéma MongoDB (favorites) 
Champ 	Type 	Description 
user_id 	String 	UUID 
ad_id 	String 	ID produit 
created_at 	Date 	Date d'ajout 
Routes API 
Méthode 	Route 	Description 
GET 	/ 	Liste (page, limit) 
GET 	/count 	Nombre 
GET 	/:adId/check 	Vérifier 
POST 	/:adId 	Ajouter 
DELETE 	/:adId 	Retirer 
 
Routes internes 
Méthode 	Route 	Description 
GET 	/internal/favorites/:userId/count 	Compter favoris 
GET 	/internal/favorites/:userId/:adId 	Vérifier favori 
 
4.10 Notifications-service (port 3010) 
Vue d'ensemble 
Fonctionnalité 	Description 
Liste 	Notifications paginées 
Count 	Nombre non lues 
Marquer lu 	Une ou toutes 
Temps réel 	WebSocket pour réception instantanée (sans rechargement) 
WebSocket temps réel 
Le client se connecte à ws://host:3010/ws?token=ACCESS_TOKEN. À chaque création de notification (via POST /internal/notifications), l'utilisateur concerné reçoit immédiatement : 
{ "type": "new_notification", "notification": { "id", "userId", "type", 
"message", "isRead", "createdAt" } } 
Authentification : Token JWT en query param, validé via Auth-service. 
Note : L'autorisation d'afficher des notifications navigateur (popup « Autoriser les notifications ») est gérée côté frontend via Notification.requestPermission(). Le backend diffuse toujours via WebSocket ; le frontend décide d'afficher ou non une notification navigateur selon la permission. Schéma MongoDB (notifications) 
Champ 	Type 	Description 
user_id 	String 	UUID 
type 	String 	Type (ex. subscription_expiry) 
message 	String 	Contenu 
is_read 	Boolean 	Lu ou non 
deleted 	Boolean 	Soft delete 
 
Routes API 
Méthode 	Route 	Description 
GET 	/ 	Liste 
GET 	/unread/count 	Nombre non lues 
PUT 	/read-all 	Tout marquer lu 
PUT 	/:id/read 	Marquer une lue 
Routes internes 
Méthode 	Route 	Description 
POST 	/internal/notifications 	Créer notification (userId, type, message) 
 
5. DIFFICULTES RENCONTREES ET SOLUTIONS 
5.1 Erreur instanceof : "Function has non-object prototype 'undefined'" 
Contexte : Au démarrage de Favorites-service et Notifications-service, erreur dans le middleware authenticate à la ligne if (err instanceof UnauthorizedError). 
Cause : Le fichier errors.js utilisait des factory functions qui retournaient des objets Error : 
UnauthorizedError: (msg) => AppError(msg, 401)  // arrow function, pas de prototype 
Les arrow functions n'ont pas de prototype. L'opérateur instanceof nécessite que le droit ait un prototype valide. 
Solution : Remplacer par des classes : 
class UnauthorizedError extends AppError {   constructor(message = 'Unauthorized') { super(message, 401); } } 
Services corrigés : Favorites-service, Notifications-service. 
 
5.2 Doublons de routes (cohérence API) 
Contexte : Plusieurs routes faisaient la même chose, créant de la confusion. 
Exemples identifiés : 
1.	PUT /me/premium (mise à jour directe) vs POST /me/subscription (demande → validation admin) 
2.	PUT /admin/users/:id/premium (admin modifie directement) vs flux d'approbation des abonnements 
3.	POST /products/:id/favorite vs POST /users/me/favorites/:id 
Solution : Suppression des doublons, une seule voie par fonctionnalité : 
•	Abonnements : uniquement via POST /me/subscription + validation admin 
•	Favoris : uniquement via POST /users/me/favorites/:adId 
•	Suppression de PUT /me/premium, PUT /admin/users/:id/premium, POST/DELETE /products/:id/favorite 
 
5.3 Réponse "Abonnement mis à jour" au lieu de "En attente de validation" 
Contexte : Lorsqu'un utilisateur demandait un abonnement, la réponse indiquait "Abonnement mis à jour" au lieu d'informer que la demande était en attente de validation admin. 
Cause : Ancien flux où createSubscription mettait à jour directement le premium dans Auth, sans validation admin. 
Solution : Refonte du Subscriptions-service avec statuts pending, active, rejected, expired. La réponse est désormais : "Demande d'abonnement envoyée. Un administrateur la validera sous peu." 
 
5.4 Erreur "Unexpected token '<'" sur "Charger les demandes" 
Contexte : En cliquant sur "Charger les demandes" (abonnements en attente), l'API renvoyait du HTML au lieu de JSON, provoquant une erreur de parsing. 
Causes possibles : 
•	Token non admin (403) avec une page d'erreur HTML 
•	Mauvaise URL (404 avec page HTML) 
•	Service Subscriptions non démarré 
Solution : Amélioration du fetch côté frontend : utiliser res.text() puis JSON.parse, avec gestion des réponses non-JSON et message explicite ("Token admin requis"). 
 
5.5 Chatbot : évolution DeepSeek → Gemini → JSON 
Contexte : Le chatbot devait initialement utiliser une IA externe (DeepSeek, puis Gemini) pour répondre aux questions. 
Difficultés : 
•	Coût des API 
•	Latence 
•	Réponses imprévisibles 
•	Dépendance à un service externe 
Solution : Passage à un chatbot basé sur un fichier JSON (chatbot-topics.json) avec flux guidé (boutons). Réponses fixes, pas de coût, maintenance simple. 
 
5.6 Products : passage de /ads à /products 
Contexte : L'API utilisait /api/v1/ads pour les annonces. Incohérence avec la sémantique "produits" dans le reste du projet. 
Solution : Renommage en /api/v1/products. La recherche reste dans Search-service (/api/v1/search). 
 
5.7 Subscriptions : stockage initial vs MongoDB 
Contexte : Le Subscriptions-service ne stockait rien : il mettait à jour directement le champ premium_level dans Auth. Impossible de gérer les demandes en attente, les dates de début/fin, les notifications d'échéance. 
Solution : Ajout de MongoDB pour stocker les demandes d'abonnement avec : 
•	status : pending, active, expired, rejected 
•	start_date, end_date 
•	previous_premium_level (pour restaurer en cas de refus) 
•	Job quotidien pour notifications 2 j / 1 j avant échéance et expiration 
 
5.8 Incohérence des formats d'erreur entre services 
Contexte : Certains services utilisaient des factory functions pour les erreurs, d'autres des classes. Comportement différent de instanceof et de l'error handler. 
Solution : Harmonisation sur des classes d'erreur (extends Error) dans tous les services. 
 
5.9 Products : addFavorite/removeFavorite redondants 
Contexte : Products-service exposait POST/DELETE /products/:id/favorite qui appelaient Usersservice. Doublon avec POST/DELETE /users/me/favorites/:id. 
Solution : Suppression des routes favoris dans Products-service. Point d'entrée unique : Usersservice. 
 
5.10 Format des réponses d'erreur 
Contexte : Chaque service pouvait renvoyer des formats d'erreur différents ({ error: "..." }, { message: "..." }, { detail: "..." }). 
Solution : Harmonisation sur un format commun : 
{ 
  "error": "Message d'erreur lisible", 
  "code": "UNAUTHORIZED", 
  "statusCode": 401 
} 
Les classes d'erreur (BadRequestError, UnauthorizedError, etc.) sont sérialisées par un error handler global dans chaque service. 
 
5.11 Indexation Search : synchronisation Products → Search 
Contexte : Les produits sont créés/modifiés dans Products-service (PostgreSQL) mais la recherche s'effectue dans Search-service (MongoDB). Il faut maintenir la cohérence entre les deux. 
Solution : Products-service appelle Search-service après chaque création/mise à jour/suppression de produit via les routes internes (POST /internal/index, PUT /internal/index/:id, DELETE /internal/index/:id). En cas d'échec de l'appel, le produit reste en base mais l'index peut être désynchronisé. Un script de réindexation en masse (POST /internal/index/bulk) permet de resynchroniser si nécessaire. 
 
6. GUIDE DE DEMARRAGE ET REFERENCES 
6.1 Démarrage unique via Docker (recommandé) 
Le backend complet se lance depuis la racine du projet avec Docker Compose (frontend exclu). 
Étapes : 
1.	Copier `.env.docker.example` en `.env.docker` 
2.	Remplir les secrets (JWT, clés inter-services, peppers, email) 
3.	Lancer la stack : `docker compose --env-file .env up --build` `ou docker compose --env-file .env up -d` 
4.	Vérifier d'abord `http://localhost:3001/health` (Auth-service en entrée API), puis les `/health` des services critiques si nécessaire 
Important : `danebcys-frontend` n'est pas conteneurisé et doit être lancé séparément (ex: `npm start` dans `danebcys-frontend`). 

6.2 Ordre de démarrage backend corrigé 
L'ordre est géré automatiquement par `docker-compose.yml` via `depends_on` + `healthcheck`. 
Le script `docker/postgres/init/01-create-databases.sql` crée les bases `auth_service` et `danebcys` au premier démarrage de PostgreSQL. 
Ordre logique appliqué : 
1.	PostgreSQL + MongoDB 
2.	pepper-primary (3098) (en parallèle des bases, sans dépendance DB) 
3.	Auth-service (3001) 
4.	Orders-service (3005), Favorites-service (3009), Notifications-service (3010), Search-service (3003), Assistance-service (3007) 
5.	Subscriptions-service (3008) — dépend de Notifications-service 
6.	Users-service (3002) — dépend de Orders/Favorites/Notifications/Subscriptions 
7.	Products-service (3004) — dépend de Search + Users 
8.	Messaging-service (3006) — dépend de Products 
9.	Auth-service (3001) expose aussi le proxy API publique 

6.3 Variables d'environnement Docker (résumé) 
Service 	Variables principales 
pepper-primary 	PORT, SERVICE_KEY, PEPPER_VALUE 
Auth 	PORT, PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, POW_SECRET, INTER_SERVICE_KEY, PEPPER_PRIMARY_URL, PEPPER_PRIMARY_KEY, EMAIL_USER, EMAIL_PASS, USERS_SERVICE_URL, PRODUCTS_SERVICE_URL, ORDERS_SERVICE_URL, MESSAGING_SERVICE_URL, ASSISTANCE_SERVICE_URL, NOTIFICATIONS_SERVICE_URL, CORS_ORIGINS, JSON_LIMIT, PROXY_TIMEOUT_MS, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_REQUESTS, AUTH_RATE_LIMIT_WINDOW_MS, AUTH_RATE_LIMIT_MAX_REQUESTS 
Users 	PORT, PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD, AUTH_SERVICE_URL, INTER_SERVICE_KEY 
Products 	PORT, PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD, AUTH_SERVICE_URL, SEARCH_SERVICE_URL, USERS_SERVICE_URL, INTER_SERVICE_KEY 
Orders 	PORT, PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD, PRODUCTS_SERVICE_URL, INTER_SERVICE_KEY, EMAIL_USER, EMAIL_PASS 
Search 	PORT, MONGO_URI, MONGO_DB_NAME, AUTH_SERVICE_URL, INTER_SERVICE_KEY 
Messaging 	PORT, MONGO_URI, MONGO_DB_NAME, AUTH_SERVICE_URL, PRODUCTS_SERVICE_URL, INTER_SERVICE_KEY 
Assistance 	PORT, MONGO_URI, MONGO_DB_NAME, AUTH_SERVICE_URL, INTER_SERVICE_KEY, EMAIL_USER, EMAIL_PASS, ASSISTANCE_EMAIL 
Subscriptions 	PORT, MONGO_URI, MONGO_DB_NAME, AUTH_SERVICE_URL, NOTIFICATIONS_SERVICE_URL, INTER_SERVICE_KEY 
Favorites 	PORT, MONGO_URI, MONGO_DB_NAME, AUTH_SERVICE_URL, INTER_SERVICE_KEY 
Notifications 	PORT, MONGO_URI, MONGO_DB_NAME, AUTH_SERVICE_URL, INTER_SERVICE_KEY 


6.4 Ports exposés (backend Docker) 
Service 	Port 
Auth-service 	3001 
Users-service 	3002 
Search-service 	3003 
Products-service 	3004 
Orders-service 	3005 
Messaging-service 	3006 
Assistance-service 	3007 
Subscriptions-service 	3008 
Favorites-service 	3009 
Notifications-service 	3010 
Auth-service (entrée API) 	3001 
pepper-primary 	3098
 
6.5 Références 
Documentation globale 
 
Document 	Description 
cahier-d-api.md 	Inventaire des routes REST, entrée unique Auth (3001), paramètres (ex. sellerId, sellerName) 
doc-tech.md 	Synthèse technique (architecture, choix) — tenir alignée avec ce document pour les évolutions récentes 
frontend/DOCUMENTATION.md 	Client Angular : routes, guards, intégration API, UX (fiche produit, boutique, footer) 
docs/MCD-DANEBCYS.md 	Modèle conceptuel de données (PostgreSQL auth_service + danebcys, MongoDB, par microservice) 
ROUTES-ABONNEMENTS.md 	Détail des routes abonnements et favoris (flux unifiés) 
 
Documentation par microservice (et client) 
Chaque microservice dispose d'un fichier DOCUMENTATION.md détaillé ; le frontend Angular suit la même convention : 
 
Service 	Fichier 	Description 
Auth-service 	Auth-service/DOCUMENTATION.md 	Auth JWT/PoW, sessions, blacklist, routes internes 
Users-service 	Users-service/DOCUMENTATION.md 	BFF profils/adresses/favoris/notifications/abonnements 
Search-service 	Search-service/DOCUMENTATION.md 	Recherche, suggestions, tendances, index interne 
Products-service 	Products-service/DOCUMENTATION.md 	Annonces produits, catégories, avis, routes internes stock/stats 
Orders-service 	Orders-service/DOCUMENTATION.md 	Panier, commandes, paiement, retours, routes internes 
Messaging-service 	Messaging-service/DOCUMENTATION.md 	Messagerie REST + WebSocket temps réel 
Assistance-service 	Assistance-service/DOCUMENTATION.md 	Chatbot JSON, tickets support, logs admin 
Subscriptions-service 	Subscriptions-service/DOCUMENTATION.md 	Demandes abonnement, validation admin, notifications 
Favorites-service 	Favorites-service/DOCUMENTATION.md 	Favoris user/ad + routes internes de vérification 
Notifications-service 	Notifications-service/DOCUMENTATION.md 	Notifications REST + WebSocket temps réel 
pepper-primary 	pepper-primary/DOCUMENTATION.md 	Service pepper externe sécurisé par X-Service-Key 
Frontend (Angular) 	frontend/DOCUMENTATION.md 	Routes, guards, services, conventions API et UX marketplace 
 
Documents de reference: 
 
Document 	Description 
README.md 	Vue d'ensemble projet et démarrage Docker backend 
cahier-d-api.md 	Référence rapide des endpoints et conventions client 
docs/MCD-DANEBCYS.md 	MCD données (SQL + NoSQL) pour modélisation Merise / outils CASE 
doc-tech.md 	Doc technique condensée (complément à documentation.md) 
ROUTES-ABONNEMENTS.md 	Flux unifiés abonnements/favoris côté API 
 
6.6 Patterns et conventions 
Structure des services 
Chaque service suit une structure similaire : 
Service/ 
├── server.js           # Point d'entrée, connexion DB 
├── src/ 
│   ├── app.js          # Express, routes, error handler 
│   ├── config/         # env, database, mongodb 
│   ├── controllers/ 
│   ├── middlewares/    # auth, rateLimiter, serviceAuth 
│   ├── routes/ 
│   ├── services/ 
│   └── utils/          # errors 
├── public/             # Interface de test (index.html, test.js) ├── init.sql ou data/   # Schéma ou données 
├── .env 
└── DOCUMENTATION.md 
Gestion des erreurs 
•	Classes d'erreur : BadRequestError, UnauthorizedError, ForbiddenError, NotFoundError, etc. 
•	Important : Utiliser des classes (extends Error), pas des factory functions. 
Rate limiting 
•	En mémoire (Map), par user_id ou ip 
•	Fenêtre et max configurable via .env 
Routes internes 
•	Préfixe /internal 
•	Protection X-Service-Key 
•	Utilisées uniquement entre services, jamais par le frontend 

7. MISE A JOUR PRODUITS BACKEND-ONLY ET ROLES (2026-03)
7.1 Règles métier Home (100% backend)
•	Meilleures ventes : classement des produits par quantité vendue sur commandes payées uniquement.
•	Tendances : produits les plus vus (views_count).
•	Mini prix : produits les moins chers (tri prix croissant).
•	Ventes flash : uniquement produits explicitement marqués en réduction par le vendeur.
•	Si aucun produit n'est en flash sale, la section "Ventes flash" reste vide.
•	Le frontend n'utilise plus de catalogues produits hardcodés pour ces sections.

7.2 Products-service (port 3004) — extensions
Nouveaux champs table products :
•	is_flash_sale (boolean)
•	flash_sale_discount_percent (integer)
•	flash_sale_price (decimal)
•	flash_sale_started_at (timestamp)
Règle de prix :
•	price renvoyé par l'API = prix effectif (prix flash si actif, sinon prix de base)
•	basePrice expose le prix hors réduction
Nouvelles routes publiques :
•	GET /api/v1/products/top-sellers?limit=8
•	GET /api/v1/products/flash-sales?limit=8
Nouvelles routes vendeur (auth) :
•	PUT /api/v1/products/:id/flash-sale { discountPercent }
•	DELETE /api/v1/products/:id/flash-sale

7.3 Orders-service (port 3005) — agrégation ventes payées
Nouvelle route interne (X-Service-Key requis) :
•	GET /internal/orders/top-products?limit=20
Réponse :
•	{ items: [{ productId, quantitySold }] }
Source de vérité :
•	SUM(order_items.quantity) GROUP BY product_id
•	Filtre strict sur orders.payment_status = 'paid'

7.4 Auth-service (entrée API, port 3001)
Proxy public produits mis à jour :
•	/api/v1/products/top-sellers et /api/v1/products/flash-sales accessibles en mode optionnel
•	les autres règles d'authentification produits sont conservées

7.5 Flux vendeur + vérification email + redirection rôles
Flux bouton "Déposer une annonce" :
1. non connecté -> /login-client (redirect=/seller/dashboard)
2. connecté mais email non vérifié -> /verify-email (redirect=/seller/dashboard)
3. connecté et email vérifié -> /seller/dashboard
Redirections auto après login :
•	admin -> /admin/dashboard
•	assistance -> /assistance/dashboard
•	vendeur -> /seller/dashboard
•	user -> /account

8. CLIENT ANGULAR MARKETPLACE, SECRETS ET COHÉRENCE VENDEUR (MISE À JOUR 2026-03)

8.1 Client Angular
•	Application dans le dossier racine `frontend/` (Angular ~21). Point d’entrée API public : `API_BASE_URL` dans `frontend/src/app/core/api.constants.ts` vers Auth-service (`/api/v1`).
•	Routes notables côté expérience publique : accueil, recherche (query `sellerId` pour filtrer par vendeur), fiche produit, panier, compte ; boutique vendeur `boutique/:sellerId` ; espace vendeur protégé par guards.
•	Fiche produit : lien vers la boutique du vendeur et libellé « Vendu par » (utilitaire `formatSellerPublicLabel` dans `frontend/src/app/utils/seller-display.ts`) ; pas de bouton « Contacter le vendeur » sur cette page.
•	Footer : action « Retour en haut » qui fait défiler `window`, `document.documentElement` et `document.body` pour couvrir les navigateurs.

8.2 Secrets
•	Les `.env` réels restent hors Git. Copie de travail locale centralisée sous `Secrets-Danebcys/` (sous-dossiers homonymes des services + `repo/`, `frontend/` si applicable), synchronisée avec `.\scripts\sync-secrets-danebcys.ps1`. Voir `Secrets-Danebcys/README.md`.

8.3 Cohérence `seller_id` / JWT en Docker
•	Les `seller_id` des annonces doivent être les UUID Auth des vendeurs. En environnement Docker, vérifier l’alignement entre utilisateurs `auth_service` et produits `danebcys` ; utiliser au besoin le script racine `scripts/assign-orphan-products-to-seller-email.js`.

8.4 Products-service et libellé vendeur
•	`GET /api/v1/products/seller/:sellerId` enrichit chaque produit avec `sellerName` via un appel interne à Auth (`GET /internal/users/:id`), à partir du username, du nom ou de l’email selon disponibilité.

---

9. MISE À JOUR ARCHITECTURE — SIMPLIFICATION (2026-06)

9.1 Contexte
Le projet passait de 12 microservices à 8 en fusionnant des « nano-services » (CRUD sans logique métier propre) dans leur domaine parent, conformément au cahier des charges (éviter la fragmentation artificielle).

9.2 Carte des services après fusion

| Service final | Port | Contient |
|---------------|------|----------|
| Auth-service | 3001 | Gateway + identité |
| Users-service | 3002 | Profil, adresses, favoris (Mongo), abonnements (Mongo + job expiration) |
| Products-service | 3004 | Catalogue (PostgreSQL) + index recherche (Mongo `products_index`) |
| Orders-service | 3005 | Panier, commandes |
| Communication-service | 3006 | Messages + notifications + WebSocket unifié `/ws` |
| Assistance-service | 3007 | Chatbot, tickets |
| pepper-primary | 3098 | Pepper externe (clé SERVICE_KEY dédiée) |

9.3 Fusions réalisées
• Favorites-service → Users-service (collection Mongo `favorites`)
• Subscriptions-service → Users-service (collection Mongo `subscriptions`, job `expirationJob`)
• Search-service → Products-service (collection Mongo `products_index`, routes `/api/v1/search`)
• Notifications-service + Messaging-service → Communication-service (collections `notifications` + `messages`, WS unique avec payload `type` discriminé)

9.4 Impact client (frontend Angular)
Aucun changement de chemins API : le frontend appelle toujours `http://localhost:3001/api/v1/*` via Auth-service. Les proxies gateway ont été mis à jour en interne.

9.5 Démarrage
Voir README.md racine : `docker compose --env-file .env.docker up --build` puis `cd frontend && npm start`.

9.6 Scripts de vérification
• `node scripts/audit-env.js` — cohérence des fichiers `.env`
• `node scripts/audit-frontend.js` — cohérence routes frontend ↔ gateway
• `node scripts/test-pepper-config.js` — config Docker du pepper unique

 

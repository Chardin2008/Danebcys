DOCUMENTATION TECHNIQUE — PLATEFORME 
DANEBCYS 
Documentation globale du projet : architecture microservices, choix techniques, justification de 
chaque décision, difficultés rencontrées et solutions. Chaque microservice est explicitement 
détaillé. 
Version : 1.0 Projet : Plateforme de vente en ligne (marketplace) — Architecture microservices 
Date : 2026 
Table des matières 
1. Introduction et objectifs 
2. Architecture globale 
3. Choix techniques et justifications 
4. Microservices détaillés 
5. Difficultés rencontrées et solutions 
6. Guide de démarrage et références 
7. Mise à jour produits backend-only et rôles (2026-03) 
8. Client Angular marketplace, secrets et cohérence vendeur (2026-03) 
1. INTRODUCTION ET OBJECTIFS 
1.1 Contexte du projet 
DANEBCYS est une plateforme de vente en ligne de type marketplace développée en 
architecture microservices. Le projet vise à permettre aux vendeurs de publier des annonces, aux 
acheteurs de rechercher et commander des produits, et à l'équipe de gérer l'ensemble via des 
outils d'administration. 
1.2 Objectifs fonctionnels 
Domaine 
Objectifs 
Authentification Inscription, connexion sécurisée, vérification email/téléphone, reset 
mot de passe 
Utilisateurs 
Recherche 
Produits 
Profils, adresses, favoris, notifications, abonnements, commandes 
Recherche full-text, filtres, autocomplétion, tendances 
CRUD annonces, catégories, avis clients 
Commandes 
Panier, création commande, paiement, retours 
Messagerie 
Fils de discussion acheteur/vendeur ; le parcours « fiche produit → chat vendeur » a été retiré du client Angular (la messagerie reste disponible ailleurs dans l’app lorsque le parcours y est branché) 
Assistance 
Chatbot, tickets support, réponses par email 
Abonnements 
Demande par l'utilisateur, validation admin, durée 1 mois 
Administration Gestion utilisateurs, rôles, abonnements, tickets 
1.3 Stack technique 
Composant 
Technologie 
Runtime 
Framework 
Node.js (v18+) 
Express.js 
Bases de données 
PostgreSQL (Auth, Users, Products, Orders), MongoDB (Search, 
Favorites, Notifications, Assistance, Subscriptions, Messaging) 
Authentification 
Communication inter
services 
JWT maison, scrypt + pepper externe, Proof of Work 
HTTP natif (module http/https), header X-Service-Key 
Email 
SMS 
Nodemailer (Gmail) 
Stub en dev, Twilio en production mais retiré  
 
2. ARCHITECTURE GLOBALE 
2.1 Carte des microservices 
 
                         ┌─────────────────────┐ 
                         │   pepper-primary    │  (3098) 
                         └──────────┬──────────┘ 
                                    │ pepper 
                                    ▼ 
                         ┌─────────────────────┐ 
                         │   Auth-service      │  (3001) PostgreSQL 
                         │   JWT, PoW, users   │ 
                         └──────────┬──────────┘ 
                                    │ validate-token, users 
         ┌──────────────────────────┼──────────────────────────┐ 
         │                          │                          │ 
         ▼                          ▼                          ▼ 
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐ 
│ Users-service   │    │ Products-service │    │ Search-service  │ 
│ (3002)          │    │ (3004)           │    │ (3003)          │ 
│ BFF, proxy      │    │ PostgreSQL       │    │ MongoDB         │ 
└────────┬────────┘    └────────┬─────────┘    └────────┬────────┘ 
         │                     │ index                  │ 
         │ proxy               ▼                        │ 
         │            ┌─────────────────┐               │ 
         │            │ Orders-service  │               │ 
         │            │ (3005)          │               │ 
         │            │ Cart, commandes │               │ 
         │            └─────────────────┘               │ 
         │                                              │ 
         ├──► Favorites (3009)    Messaging (3006)      │ 
         ├──► Notifications (3010)                      │ 
         ├──► Subscriptions (3008)                      │ 
         │                                              │ 
         │            ┌─────────────────┐               │ 
         │            │ Assistance      │               │ 
         │            │ (3007)          │               │ 
         │            │ Chatbot, tickets│               │ 
         │            └─────────────────┘               │ 
         └──────────────────────────────────────────────┘ 
2.2 Répartition des données 
Service 
Base 
Collections/Tables 
Auth 
Description 
PostgreSQL users, roles, sessions, 
email_verifications, 
password_resets, 
phone_verifications 
Comptes, tokens, 
vérifications 
Users 
PostgreSQL addresses 
Adresses de livraison 
(profil via Auth) 
Products 
PostgreSQL products, categories, reviews, 
ads_promotions 
Annonces, catégories, 
avis 
Orders 
PostgreSQL cart_items, orders, order_items, 
payments 
Panier, commandes, 
paiements 
Search 
MongoDB products_index 
MongoDB favorites 
Index de recherche 
(alimenté par Products) 
Favorites 
Notifications 
MongoDB notifications 
Favoris user_id + ad_id 
Assistance 
Notifications in-app 
MongoDB tickets, admin_logs 
Tickets support, logs 
admin 
Subscriptions MongoDB 
subscriptions 
Demandes abonnements 
(pending, active, expired, 
rejected) 
Messaging 
MongoDB messages 
Messages entre 
utilisateurs 
2.3 Users-service : rôle de BFF (Backend for Frontend) 
Le Users-service agit comme point d'entrée principal pour les données utilisateur. Il fait proxy 
vers : 
• Favorites-service : favoris 
• Notifications-service : notifications 
• Subscriptions-service : abonnements 
• Orders-service : commandes 
Choix : Le frontend peut appeler un seul service (/api/v1/users/...) pour la majorité des 
fonctionnalités utilisateur, au lieu de connaître tous les ports et chemins. Cela simplifie 
l'intégration et permet une évolution des services backend sans impacter le frontend. 

2.4 Entrée API publique unique (Auth-service, port 3001) 
Depuis la mise à jour 2026-03, le client web (Angular) et les intégrations externes doivent en principe 
cibler une seule base URL : `http://localhost:3001/api/v1` (Auth-service). Auth agit comme reverse 
proxy vers Users, Products, Search, Orders, Messaging, Assistance, Subscriptions, Favorites et 
Notifications. Les ports directs des microservices (3002–3010, etc.) restent utiles pour le debug, 
les appels inter-services et les healthchecks Docker. Voir aussi `cahier-d-api.md` et `README.md` racine. 

3. CHOIX TECHNIQUES ET JUSTIFICATIONS 
3.1 Authentification : JWT maison (sans librairie) 
Choix : Implémentation manuelle de JWT (HMAC-SHA256, Base64URL) au lieu de 
jsonwebtoken ou Passport. 
Justification : 
• Contrôle total sur la signature et la vérification 
• Pas de dépendance externe pour un composant critique 
• Alignement avec une approche « zéro librairie d'auth externe » 
Inconvénient : Maintenance manuelle, pas de support des algorithmes avancés (RS256, etc.). 
3.2 Pepper externe (microservice pepper-primary) 
Choix : Le hash du mot de passe utilise un pepper obtenu via pepper-primary (port 3098). 
Justification : 
• Le pepper n'est jamais stocké dans le code ou la base Auth 
• En cas de compromission de la base Auth, les mots de passe restent protégés 
• Séparation des secrets (pepper ≠ base Auth) 
Évolution : double pepper retiré en 2026-06 (voir documentation.md §3.2). 
Difficulté : Dépendance à pepper-primary au démarrage. Si le service est down, l'auth peut 
échouer. 
3.3 Proof of Work (PoW) sur signup/login 
Choix : Les routes sensibles (signup, login, forgot-password, reset-password) exigent la 
résolution d'un challenge PoW avant envoi. 
Justification : 
• Limitation des attaques par force brute et bots 
• Le client doit calculer un nonce tel que SHA256(challenge + nonce) commence par N 
zéros 
• Coût calcul côté client, gratuit côté serveur 
3.4 PostgreSQL + MongoDB (bases hybrides) 
Choix : PostgreSQL pour les données transactionnelles (users, commandes, produits), MongoDB 
pour les données documentaires et l'indexation. 
Justification : 
• PostgreSQL : ACID, relations, contraintes, requêtes SQL complexes 
• MongoDB : flexibilité schéma, index full-text, agrégations, scalabilité horizontale 
pour la recherche 
Difficulté : Deux stacks à maintenir, pas de transactions distribuées entre les deux. 
3.5 Search-service : index séparé des produits 
Choix : Les produits sont stockés dans Products-service (PostgreSQL) et indexés dans Search
service (MongoDB). La recherche ne lit jamais PostgreSQL directement. 
Justification : 
• Découplage : la recherche peut évoluer (filtres, tri, full-text) sans toucher Products 
• Performance : MongoDB optimisé pour les requêtes de recherche 
• Pas d'Elasticsearch : solution légère, index poussé par Products au lieu d'un crawl 
3.6 Communication inter-services : HTTP natif 
Choix : Utilisation du module http/https de Node.js, sans Axios ni node-fetch. 
Justification : 
• Pas de dépendance externe pour les appels HTTP 
• Contrôle fin sur les timeouts, headers, erreurs 
Inconvénient : Code plus verbeux (Promises manuelles, parsing JSON). 
3.7 Authentification inter-services : X-Service-Key 
Choix : Les routes internes (/internal/*) sont protégées par un header X-Service-Key comparé à 
INTER_SERVICE_KEY (parfois via SHA-256 + timingSafeEqual). 
Justification : 
• Les routes internes ne sont pas exposées au public 
• Seuls les services connaissant la clé peuvent appeler 
• Évite les appels non autorisés entre microservices 
3.8 Abonnements : flux demande → validation admin 
Choix : L'utilisateur demande un abonnement (POST). Un admin valide ou refuse. En cas de 
validation : début = jour de validation, durée = 1 mois. En cas de refus : retour au niveau 
premium initial. 
Justification : 
• Contrôle humain sur les abonnements (évite les abus) 
• Dates fixes : pas de saisie manuelle par l'admin 
• Notifications automatiques 2 j et 1 j avant échéance 
• À l'expiration : passage à none, l'utilisateur peut redemander 
3.9 Chatbot : JSON sans IA externe 
Choix : Le chatbot d'assistance est basé sur un fichier chatbot-topics.json (catégories, sujets, 
réponses). Flux type Telegram : boutons successifs (catégorie → sujet → Oui/Non). 
Justification : 
• Pas de coût API (DeepSeek, Gemini, etc.) 
• Réponses maîtrisées et prévisibles 
• Maintenance simple : éditer le JSON 
• Si « Non » ou « pas répertorié » : redirection vers formulaire de ticket 
Évolution : Initialement prévu avec DeepSeek puis Gemini ; remplacé par JSON pour simplicité 
et coût nul. 
3.10 Tickets assistance : réponses par email uniquement 
Choix : Pas de réponse in-app par un agent. Les réponses se font par email (Nodemailer). 
L'admin peut uniquement changer le statut (open, in_progress, resolved, closed). 
Justification : 
• Simplification du flux : pas de messagerie bidirectionnelle dans l'app 
• L'email reste le canal officiel de support 
• Réduction des actions admin (pas d'assignation, pas de réponse agent in-app) 
3.11 Gestion des erreurs : classes vs factory functions 
Choix : Utiliser des classes (extends Error) pour les erreurs, pas des factory functions. 
Justification : L'opérateur instanceof nécessite que le constructeur ait un prototype valide. Les 
arrow functions n'ont pas de prototype, ce qui provoque l'erreur « Function has non-object 
prototype 'undefined' in instanceof check ». 
3.12 Messages et notifications en temps réel (WebSocket) 
Choix : WebSocket pour la messagerie et les notifications, afin d'éviter le rechargement de page 
pour voir les nouveaux messages. 
Justification : 
• Messagerie : Quand un client envoie un message au vendeur (ou inversement), le 
destinataire reçoit immédiatement un événement new_message sur sa connexion 
WebSocket. 
• Notifications : Quand un service crée une notification (ex. abonnement expirant), 
l'utilisateur reçoit immédiatement new_notification sur sa connexion WebSocket. 
• Authentification : Connexion via ws://host:port/ws?token=ACCESS_TOKEN. Le 
serveur valide le token avant d'accepter l'upgrade. 
Implémentation : Bibliothèque ws, connexion sur le même serveur HTTP que l'API REST. Map 
userId -> Set<WebSocket> pour diffuser aux bons utilisateurs. 
L'autorisation navigateur (« Autoriser les notifications ») : Gérée côté frontend avec 
Notification.requestPermission(). Le backend diffuse toujours via WebSocket ; le frontend décide 
d'afficher ou non une notification navigateur selon la permission. 
4. MICROSERVICES DETAILLES 
4.0 Service pepper (pepper-primary) 
Vue d'ensemble 
pepper-primary (port 3098) est un microservice léger qui expose un pepper (secret) utilisé pour le hashage des mots de passe. Le pepper n'est 
jamais stocké dans Auth-service : il est récupéré à la volée lors du signup et du login. 
Service 
Port 
Rôle 
pepper-primary 3098 Pepper externe (PEPPER_VALUE) 
Architecture 
Serveur HTTP minimal (module http natif, sans Express) : 
pepper-primary/ 
├── server.js      # Point d'entrée unique 
├── .env           # PORT, SERVICE_KEY, PEPPER_VALUE 
└── package.json   # dotenv uniquement 
Routes 
Méthode Route Protection 
GET 
Description 
GET 
/pepper X-Service-Key Retourne { pepper: "..." } 
/health Aucune 
Health check 
Sécurité 
• X-Service-Key : Requis pour /pepper. Comparaison via timingSafeEqual sur les hash 
SHA-256 des clés (évite les attaques par timing). 
• PEPPER_VALUE : Secret stocké uniquement dans .env de pepper-primary. 
Jamais dans Auth-service. 
Usage (Auth-service) 
Auth récupère le pepper via GET /pepper puis : scrypt(password + pepper, salt). 
Variables d'environnement 
Variable 
Description 
PORT 
SERVICE_KEY 
3098 
Clé partagée avec Auth-service (pour X-Service-Key) 
PEPPER_VALUE Secret pepper (chaîne aléatoire longue) 
Difficulté : dépendance au démarrage 
Problème : Auth-service démarre et appelle pepper-primary pour signup/login. Si pepper-primary est down, l'authentification échoue. 
Mitigation : S'assurer que pepper-primary est démarré avant Auth-service (healthcheck Docker). 
4.1 Auth-service (port 3001) 
Vue d'ensemble 
Fonctionnalité 
Technologie 
Hash mot de passe crypto.scrypt (N=16384, r=8, p=1) 
Pepper 
JWT 
Pepper externe via pepper-primary (port 3098) 
Maison (HMAC-SHA256, Base64URL) 
Refresh tokens 
Proof of Work 
Rotation avec détection de réutilisation 
SHA-256, difficulté dynamique 
Email 
SMS 
Nodemailer (Gmail) 
Stub dev (Twilio en production) 
Architecture 
Auth-service/ 
├── src/ 
│   ├── config/         # database.js, env.js 
│   ├── controllers/    # auth.controller.js 
│   
├── middlewares/    # auth, pow, rateLimiter, serviceAuth 
│   ├── routes/        # auth.routes, internal.routes 
│   ├── services/      # auth, token, pepper, mail 
│   └── utils/          # hash, jwt, errors 
├── init.sql 
├── public/             # Interface de test 
└── server.js 
Schéma PostgreSQL 
Table 
Description 
roles 
users 
user, vendeur, assistance, admin 
Comptes (UUID PK, soft delete, premium_level) 
sessions 
email_verifications Codes 6 chiffres, expire 15 min 
password_resets 
Refresh tokens hashés, fingerprint, IP 
Codes reset mot de passe 
phone_verifications Codes SMS 
Routes API 
Méthode 
Route 
Protection 
Description 
GET /pow-challenge IP rate limit Obtenir challenge PoW 
POST /signup PoW Inscription 
POST /login PoW Connexion 
POST /forgot-password PoW Demande reset 
POST /reset-password PoW Reset mot de passe 
POST /refresh Token rate limit Rafraîchir tokens 
POST /logout Auth Déconnexion 
GET /me Auth Profil connecté 
POST /verify-email Auth Vérifier email 
POST /send-phone-code Auth Envoyer code SMS 
POST /verify-phone Auth Vérifier téléphone 
Routes internes (X-Service-Key) 
Route Description 
POST /internal/validate-token Valider un access token 
GET /internal/users Lister users (pagination, filtres) 
GET /internal/users/:id Détail user 
PUT /internal/users/:id Modifier profil 
PUT /internal/users/:id/role Modifier rôle 
PUT /internal/users/:id/premium Modifier premium 
DELETE /internal/users/:id Soft delete 
PUT /internal/users/:id/restore Restaurer 
GET /internal/roles Liste des rôles 
Refresh Token Rotation 
1. Le client envoie POST /refresh avec l'ancien refreshToken. 
2. Le service vérifie le hash du token en base (sessions). 
3. Si valide → crée un nouveau accessToken + refreshToken, supprime l'ancien. 
4. Si réutilisation détectée (token déjà utilisé) → révoque toutes les sessions de 
l'utilisateur (protection contre le vol de token). 
Rate limiting Auth 
Limiter Clé Fenêtre Max 
tokenLimiter user:{id} 15 min 100 
preAuthTokenLimiter JWT payload 15 min 100 
challengeLimiter ip:{ip} 1 min 30 
 
4.2 Users-service (port 3002) 
Vue d'ensemble 
Fonctionnalité 
Stockage 
Profils 
Description 
Auth (proxy) 
Adresses 
Lecture/écriture via API interne 
PostgreSQL 
Favoris 
CRUD, adresse par défaut unique 
Favorites (proxy) 
Notifications 
Proxy vers Favorites-service 
Notifications (proxy) 
Commandes 
Proxy vers Notifications-service 
Orders (proxy) 
Abonnements 
GET /me/orders 
Subscriptions (proxy) Demande + validation admin 
Architecture 
Users-service/ 
│                   
├── src/ 
│   ├── controllers/    # profile, address, favorite, admin 
│   ├── services/       # authClient, ordersClient, favoritesProxy, 
│   │                   # notificationsProxy, subscriptionsProxy, 
│   
# profile, address 
│   └── routes/         # user, admin, internal 
├── init.sql            # Table addresses 
└── public/ 
Routes utilisateur (/api/v1/users) 
Méthode 
Route 
GET 
/me 
Description 
Profil complet 
PUT 
/me 
DELETE /me 
/me/orders 
Modifier profil 
Supprimer compte 
GET 
GET 
Mes commandes 
/me/notifications 
GET 
Mes notifications 
/me/notifications/unread 
PUT 
Nombre non lues 
/me/notifications/read-all Tout marquer lu 
PUT 
GET 
/me/notifications/:id/read Marquer une lue 
/me/subscription 
POST 
Mon abonnement 
/me/subscription 
GET 
Demander un abonnement 
/me/addresses 
Mes adresses 
POST 
/me/addresses 
Ajouter adresse 
GET 
/me/addresses/:id 
Détail adresse 
PUT 
/me/addresses/:id 
DELETE /me/addresses/:id 
Modifier 
Supprimer 
PUT 
GET 
/me/addresses/:id/default Définir par défaut 
/me/favorites 
Mes favoris 
/me/favorites/count 
Nombre favoris 
GET 
GET 
POST 
/me/favorites/:adId/check Vérifier favori 
/me/favorites/:adId 
DELETE /me/favorites/:adId 
Ajouter favori 
Retirer favori 
GET 
/:id 
Routes admin (/api/v1/users/admin) 
Méthode 
Route 
Profil public 
GET 
Description 
/roles 
GET 
Liste des rôles 
/users 
GET 
Liste utilisateurs 
/users/:id 
PUT 
Détail utilisateur 
/users/:id/role 
DELETE /users/:id 
/users/:id/restore 
Modifier rôle 
Soft delete 
PUT 
GET 
Restaurer 
/subscriptions/pending 
PUT 
Demandes abonnements 
/subscriptions/:id/approve Valider (1 mois) 
PUT 
/subscriptions/:id/reject 
4.3 Search-service (port 3003) 
Vue d'ensemble 
Fonctionnalité 
Technologie 
Refuser 
Recherche 
Filtres 
MongoDB regex (non-strict) 
Prix, ville, catégorie, seller 
Autocomplétion Titre, ville, catégorie 
Tendances 
Indexation 
Tri par views_count 
API interne (Products pousse) 
Schéma MongoDB (products_index) 
Champ 
Type 
product_id 
String 
Description 
title, description 
ID produit 
String 
price, stock 
Contenu 
Number Données produit 
city, country 
category_id, category_name String 
String 
Localisation 
Catégorie 
seller_id, seller_name 
views_count 
String 
Vendeur 
Number Compteur vues 
deleted 
Boolean Soft delete 
Routes API 
Méthode Route Description 
GET / Recherche (q, categoryId, city, minPrice, maxPrice, sort, page, limit, **sellerId** pour filtrer sur `seller_id` dans l’index Mongo) 
GET /suggestions Autocomplétion titres 
GET /suggestions/cities Autocomplétion villes 
GET /suggestions/categories Autocomplétion catégories 
GET /categories Catégories avec compteurs 
GET /categories/tree Arbre des 14 catégories 
GET /trending Produits les plus vus 
GET /product/:id Détail produit (+ incrémente vues) 
Routes internes 
Méthode Route Description 
POST /internal/index Indexer un produit 
POST /internal/index/bulk Indexation en masse 
PUT /internal/index/:id Mettre à jour 
DELETE /internal/index/:id Supprimer de l'index 
POST /internal/index/:id/view Incrémenter vues 
 
4.4 Products-service (port 3004) 
Vue d'ensemble 
Fonctionnalité Description 
CRUD produits Création, modification, suppression (soft delete) 
Catégories Arbre hiérarchique (14 parentes + sous-catégories) 
Avis Note 1-5, 1 par user/produit 
Détail Moyenne avis + 10 derniers avis, enrichis avec userName 
Schéma PostgreSQL 
Table Description 
categories Catégories hiérarchiques 
products Annonces (seller_id, category_id, price, stock, etc.) 
reviews Avis (product_id, user_id, rating, comment) 
ads_promotions Promotions 
Routes API (préfixe `/api/v1/products` ; accès client via Auth-service) 
Méthode Route Auth Description 
GET /:id Non Détail produit (incrémente les vues) 
GET /categories Non Arbre catégories 
GET /top-sellers Non Home : meilleures ventes (quantités vendues, commandes payées) 
GET /flash-sales Non Home : ventes flash actives 
GET /seller/:sellerId Non Annonces du vendeur ; chaque item peut inclure `sellerName` (enrichissement via Auth `GET /internal/users/:id`) ; absent si Auth indisponible 
GET /:id/reviews Non Avis paginés 
GET /me Oui (vendeur) Mes annonces 
POST / Oui (vendeur) Créer un produit 
PUT /:id Oui (propriétaire) Modifier 
DELETE /:id Oui (propriétaire) Supprimer (soft delete) 
PUT /:id/flash-sale Oui (vendeur) Activer / mettre à jour réduction flash 
DELETE /:id/flash-sale Oui (vendeur) Retirer la réduction flash 
POST /:id/reviews Oui Ajouter un avis 
Communication inter-services 
• Auth-service : validation token, infos utilisateur 
• Search-service : indexation à la création/mise à jour 
• Users-service : vérifier si produit en favori (internal) 
4.5 Orders-service (port 3005) 
Vue d'ensemble 
Fonctionnalité 
Description 
Panier 
Commandes 
Add, list, update, remove 
Create, list, detail, status, return, pay 
Paiement 
Frais livraison 
Simulation (pending → paid) 
Gratuit ≥50€, sinon 4.99€ 
Schéma PostgreSQL 
Table 
Description 
cart_items 
orders 
Panier (user_id, product_id, quantity) 
Commandes (statut, montant, adresse) 
order_items Lignes de commande 
payments 
Paiements 
Routes API 
Méthode 
Route 
POST 
/api/v1/cart/add 
Description 
Ajouter au panier 
/api/v1/cart 
Voir le panier 
GET 
PUT 
/api/v1/cart/:itemId 
DELETE /api/v1/cart/:itemId 
/api/v1/orders 
Modifier quantité 
Retirer 
POST 
GET 
Créer commande 
/api/v1/orders 
GET 
Liste commandes 
/api/v1/orders/:id 
PUT 
Détail 
/api/v1/orders/:id/status Changer statut 
POST 
POST 
/api/v1/orders/:id/return Demander retour 
/api/v1/orders/:id/pay 
Simuler paiement 
Transitions de statut 
pending → paid, cancelled 
paid → shipped, cancelled 
shipped → delivered, returned 
delivered → returned 
4.6 Messaging-service (port 3006) 
Vue d'ensemble 
Fonctionnalité 
Description 
Liés à une annonce (thread_code) 
Fils de 
discussion 
Inbox 
Envoi 
Boîte de réception avec dernier message 
Détermination automatique destinataire (vendeur ou acheteur) 
Temps réel 
WebSocket pour réception instantanée des messages (sans 
rechargement) 
WebSocket temps réel 
Le client se connecte à ws://host:3006/ws?token=ACCESS_TOKEN. À chaque nouveau message 
envoyé (POST /:adId), le destinataire reçoit immédiatement un événement via WebSocket : 
{ "type": "new_message", "message": { "messageId", "ad_id", "thread_code", 
"sender_id", "receiver_id", "content", "is_read", "created_at" } } 
Authentification : Le token (access token JWT) est passé en query param. Le serveur valide via 
Auth-service avant d'accepter la connexion. 
Schéma MongoDB (messages) 
Champ 
Type 
ad_id 
Description 
String 
ID annonce 
thread_code 
String 
sender_id, receiver_id String 
Identifiant fil (ad_id_sortedUserIds) 
UUID 
content 
is_read 
String 
Contenu 
Boolean Lu ou non 
deleted 
Boolean Soft delete 
Routes API 
Méthode 
Route 
GET 
Description 
/inbox 
GET 
Boîte de réception 
/unread/count 
GET 
/:adId 
Nombre non lus 
/thread/:threadCode Messages d'un fil 
GET 
POST 
Messages d'une annonce 
/:adId 
PUT 
Envoyer message 
/:messageId/read 
Marquer lu 
4.7 Assistance-service (port 3007) 
Vue d'ensemble 
Fonctionnalité 
Chatbot 
Description 
Flux boutons (catégories → sujets → Oui/Non) 
Tickets 
Réponses 
Création, liste, détail 
Par email uniquement (Nodemailer) 
Admin 
Liste tickets, changement statut, logs 
Schéma MongoDB 
Collection 
Description 
tickets 
ticket_id, user_id, subject, status, messages 
admin_logs user_id, action, details, timestamp 
Fichier chatbot-topics.json 
Structure : { greeting, notListedLabel, categories: [{ id, label, message, topics: [{ id, label, 
answer }] }] } 
Routes API 
Méthode 
Route 
Auth 
GET 
/chat/start 
Description 
Non 
Démarrer chat 
POST 
/chat 
Non 
Répondre (step, categoryId, topicId, 
satisfied) 
GET 
/tickets 
/tickets 
Oui 
Mes tickets 
POST 
Oui 
Créer ticket 
GET 
/tickets/:ticketId 
Oui 
Détail 
GET 
/admin/tickets 
PUT 
/admin/logs 
Admin Tous les tickets 
/admin/tickets/:ticketId/status Admin Changer statut 
GET 
POST 
Admin Logs 
/admin/logs 
Admin Créer log 
4.8 Subscriptions-service (port 3008) 
Vue d'ensemble 
Fonctionnalité 
Description 
Demande 
Validation 
Utilisateur demande (premium, premium_avancee, etudiant) 
Admin valide (1 mois) ou refuse 
Refus 
Expiration 
Retour au niveau premium initial 
Passage à none, notification, possibilité de redemander 
Notifications 
2 j et 1 j avant échéance 
Schéma MongoDB (subscriptions) 
Champ 
Type 
Description 
user_id 
String 
UUID utilisateur 
premium_level 
String 
previous_premium_level String 
String 
Niveau demandé 
Niveau avant demande (pour restauration refus) 
status 
start_date, end_date 
pending, active, expired, rejected 
Date 
notified_2d, notified_1d 
Dates (remplies à la validation) 
Boolean Notifications envoyées 
Job quotidien 
• Vérification des abonnements actifs 
• Si end_date dépassée → expire (Auth premium = none, notification) 
• Si 2 jours avant → notification « expire dans 2 jours » 
• Si 1 jour avant → notification « expire demain » 
Routes API 
Méthode 
Route 
Auth 
GET 
/me 
Description 
Oui 
Mon abonnement 
/ 
Oui 
Demander abonnement 
POST 
GET 
/admin/pending 
PUT 
Admin Demandes en attente 
/admin/:id/approve Admin Valider (1 mois) 
PUT 
/admin/:id/reject 
Admin Refuser 
4.9 Favorites-service (port 3009) 
Vue d'ensemble 
Fonctionnalité 
Description 
Liste 
Count 
Favoris paginés 
Nombre total 
Check 
Add/Remove 
Vérifier si produit en favori 
Ajouter ou retirer 
Schéma MongoDB (favorites) 
Champ Type Description 
user_id 
ad_id 
String UUID 
String ID produit 
created_at Date Date d'ajout 
Routes API 
Méthode 
Route 
GET 
Description 
/ 
GET 
Liste (page, limit) 
/count 
GET 
/:adId 
Nombre 
/:adId/check Vérifier 
POST 
DELETE /:adId 
Ajouter 
Retirer 
Routes internes 
Méthode 
Route 
GET 
Description 
GET 
/internal/favorites/:userId/count Compter favoris 
/internal/favorites/:userId/:adId Vérifier favori 
4.10 Notifications-service (port 3010) 
Vue d'ensemble 
Fonctionnalité 
Description 
Notifications paginées 
Liste 
Count 
Marquer lu 
Temps réel 
Nombre non lues 
Une ou toutes 
WebSocket pour réception instantanée (sans rechargement) 
WebSocket temps réel 
Le client se connecte à ws://host:3010/ws?token=ACCESS_TOKEN. À chaque création de 
notification (via POST /internal/notifications), l'utilisateur concerné reçoit immédiatement : 
{ "type": "new_notification", "notification": { "id", "userId", "type", 
"message", "isRead", "createdAt" } } 
Authentification : Token JWT en query param, validé via Auth-service. 
Note : L'autorisation d'afficher des notifications navigateur (popup « Autoriser les notifications ») 
est gérée côté frontend via Notification.requestPermission(). Le backend diffuse toujours via 
WebSocket ; le frontend décide d'afficher ou non une notification navigateur selon la permission. 
Schéma MongoDB (notifications) 
Champ Type 
Description 
user_id 
String 
UUID 
type 
String 
message String 
Type (ex. subscription_expiry) 
Contenu 
is_read 
deleted 
Boolean Lu ou non 
Boolean Soft delete 
Routes API 
Méthode 
Route 
GET 
Description 
/ 
GET 
/read-all 
Liste 
/unread/count Nombre non lues 
PUT 
PUT 
Tout marquer lu 
/:id/read 
Marquer une lue 
Routes internes 
Méthode 
Route 
POST 
Description 
/internal/notifications Créer notification (userId, type, message) 
5. DIFFICULTES RENCONTREES ET SOLUTIONS 
5.1 Erreur instanceof : "Function has non-object prototype 'undefined'" 
Contexte : Au démarrage de Favorites-service et Notifications-service, erreur dans le middleware 
authenticate à la ligne if (err instanceof UnauthorizedError). 
Cause : Le fichier errors.js utilisait des factory functions qui retournaient des objets Error : 
UnauthorizedError: (msg) => AppError(msg, 401)  // arrow function, pas de 
prototype 
Les arrow functions n'ont pas de prototype. L'opérateur instanceof nécessite que le droit ait un 
prototype valide. 
Solution : Remplacer par des classes : 
class UnauthorizedError extends AppError { 
constructor(message = 'Unauthorized') { super(message, 401); } 
} 
Services corrigés : Favorites-service, Notifications-service. 
5.2 Doublons de routes (cohérence API) 
Contexte : Plusieurs routes faisaient la même chose, créant de la confusion. 
Exemples identifiés : 
1. PUT /me/premium (mise à jour directe) vs POST /me/subscription (demande → 
validation admin) 
2. PUT /admin/users/:id/premium (admin modifie directement) vs flux d'approbation 
des abonnements 
3. POST /products/:id/favorite vs POST /users/me/favorites/:id 
Solution : Suppression des doublons, une seule voie par fonctionnalité : 
• Abonnements : uniquement via POST /me/subscription + validation admin 
• Favoris : uniquement via POST /users/me/favorites/:adId 
• Suppression de PUT /me/premium, PUT /admin/users/:id/premium, 
POST/DELETE /products/:id/favorite 
5.3 Réponse "Abonnement mis à jour" au lieu de "En attente de validation" 
Contexte : Lorsqu'un utilisateur demandait un abonnement, la réponse indiquait "Abonnement 
mis à jour" au lieu d'informer que la demande était en attente de validation admin. 
Cause : Ancien flux où createSubscription mettait à jour directement le premium dans Auth, sans 
validation admin. 
Solution : Refonte du Subscriptions-service avec statuts pending, active, rejected, expired. La 
réponse est désormais : "Demande d'abonnement envoyée. Un administrateur la validera sous 
peu." 
5.4 Erreur "Unexpected token '<'" sur "Charger les demandes" 
Contexte : En cliquant sur "Charger les demandes" (abonnements en attente), l'API renvoyait du 
HTML au lieu de JSON, provoquant une erreur de parsing. 
Causes possibles : 
• Token non admin (403) avec une page d'erreur HTML 
• Mauvaise URL (404 avec page HTML) 
• Service Subscriptions non démarré 
Solution : Amélioration du fetch côté frontend : utiliser res.text() puis JSON.parse, avec gestion 
des réponses non-JSON et message explicite ("Token admin requis"). 
5.5 Chatbot : évolution DeepSeek → Gemini → JSON 
Contexte : Le chatbot devait initialement utiliser une IA externe (DeepSeek, puis Gemini) pour 
répondre aux questions. 
Difficultés : 
• Coût des API 
• Latence 
• Réponses imprévisibles 
• Dépendance à un service externe 
Solution : Passage à un chatbot basé sur un fichier JSON (chatbot-topics.json) avec flux guidé 
(boutons). Réponses fixes, pas de coût, maintenance simple. 
5.6 Products : passage de /ads à /products 
Contexte : L'API utilisait /api/v1/ads pour les annonces. Incohérence avec la sémantique 
"produits" dans le reste du projet. 
Solution : Renommage en /api/v1/products. La recherche reste dans Search-service 
(/api/v1/search). 
5.7 Subscriptions : stockage initial vs MongoDB 
Contexte : Le Subscriptions-service ne stockait rien : il mettait à jour directement le champ 
premium_level dans Auth. Impossible de gérer les demandes en attente, les dates de début/fin, les 
notifications d'échéance. 
Solution : Ajout de MongoDB pour stocker les demandes d'abonnement avec : 
• status : pending, active, expired, rejected 
• start_date, end_date 
• previous_premium_level (pour restaurer en cas de refus) 
• Job quotidien pour notifications 2 j / 1 j avant échéance et expiration 
5.8 Incohérence des formats d'erreur entre services 
Contexte : Certains services utilisaient des factory functions pour les erreurs, d'autres des classes. 
Comportement différent de instanceof et de l'error handler. 
Solution : Harmonisation sur des classes d'erreur (extends Error) dans tous les services. 
5.9 Products : addFavorite/removeFavorite redondants 
Contexte : Products-service exposait POST/DELETE /products/:id/favorite qui appelaient Users
service. Doublon avec POST/DELETE /users/me/favorites/:id. 
Solution : Suppression des routes favoris dans Products-service. Point d'entrée unique : Users
service. 
5.10 Format des réponses d'erreur 
Contexte : Chaque service pouvait renvoyer des formats d'erreur différents ({ error: "..." }, { 
message: "..." }, { detail: "..." }). 
Solution : Harmonisation sur un format commun : 
{ 
"error": "Message d'erreur lisible", 
"code": "UNAUTHORIZED", 
"statusCode": 401 
} 
Les classes d'erreur (BadRequestError, UnauthorizedError, etc.) sont sérialisées par un error 
handler global dans chaque service. 
5.11 Indexation Search : synchronisation Products → Search 
Contexte : Les produits sont créés/modifiés dans Products-service (PostgreSQL) mais la 
recherche s'effectue dans Search-service (MongoDB). Il faut maintenir la cohérence entre les 
deux. 
Solution : Products-service appelle Search-service après chaque création/mise à jour/suppression 
de produit via les routes internes (POST /internal/index, PUT /internal/index/:id, DELETE 
/internal/index/:id). En cas d'échec de l'appel, le produit reste en base mais l'index peut être 
désynchronisé. Un script de réindexation en masse (POST /internal/index/bulk) permet de 
resynchroniser si nécessaire. 
6. GUIDE DE DEMARRAGE ET REFERENCES 
6.1 Ordre de démarrage recommandé 
1. PostgreSQL  
2. MongoDB (ou Atlas) 
3. pepper-primary (3098) 
4. Auth-service (3001) 
6. Users-service (3002) 
7. Search-service (3003) 
8. Products-service (3004) 
9. Orders-service (3005) 
10. Messaging-service (3006) 
11. Assistance-service (3007) 
12. Subscriptions-service (3008) 
13. Favorites-service (3009) 
14. Notifications-service (3010) 
6.2 Variables d'environnement par service (résumé) 
Service 
Variables principales 
PORT, SERVICE_KEY, PEPPER_VALUE 
pepper
primary 
pepper
service 
PORT, SERVICE_KEY, PEPPER_VALUE 
Auth 
PORT, DATABASE_URL, JWT_SECRET, PEPPER_PRIMARY_URL, 
PEPPER_SERVICE_URL, INTER_SERVICE_KEY, GMAIL_USER, 
GMAIL_APP_PASSWORD, etc. 
Users 
PORT, DATABASE_URL, AUTH_SERVICE_URL, ORDERS_SERVICE_URL, 
FAVORITES_SERVICE_URL, NOTIFICATIONS_SERVICE_URL, 
SUBSCRIPTIONS_SERVICE_URL, INTER_SERVICE_KEY 
Products 
PORT, DATABASE_URL, AUTH_SERVICE_URL, SEARCH_SERVICE_URL, 
USERS_SERVICE_URL, INTER_SERVICE_KEY 
Orders 
Search 
PORT, DATABASE_URL, AUTH_SERVICE_URL, INTER_SERVICE_KEY 
PORT, MONGODB_URI, PRODUCTS_SERVICE_URL, INTER_SERVICE_KEY 
PORT, MONGODB_URI, AUTH_SERVICE_URL, INTER_SERVICE_KEY 
Messaging 
Assistance 
PORT, MONGODB_URI, AUTH_SERVICE_URL, GMAIL_*, 
INTER_SERVICE_KEY 
Subscriptions PORT, MONGODB_URI, AUTH_SERVICE_URL, 
NOTIFICATIONS_SERVICE_URL, INTER_SERVICE_KEY 
Favorites 
Notifications 
PORT, MONGODB_URI, AUTH_SERVICE_URL, INTER_SERVICE_KEY 
PORT, MONGODB_URI, AUTH_SERVICE_URL, INTER_SERVICE_KEY 
6.3 Références 
Documentation globale 
Document 
Description 
ROUTES-ABONNEMENTS.md Détail des routes abonnements et favoris (flux unifiés) 
Documentation par microservice 
Chaque microservice dispose d'un fichier DOCUMENTATION.md détaillé (architecture, 
schémas, endpoints, variables d'environnement) : 
Service 
Fichier 
Auth-service 
Description 
Auth-service/Auth-doc.MD 
Documentation technique complète 
(JWT maison, scrypt, pepper externe, 
PoW, schéma DB, exemples cURL) 
Auth-service 
Auth
service/DOCUMENTATION.md 
pepper
primary/DOCUMENTATION.md 
Version condensée, renvoie vers 
Auth-doc.MD 
pepper
primary 
Pepper externe (port 3098) 
Users-service 
Users
service/DOCUMENTATION.md 
Profils, adresses, favoris, 
notifications, abonnements (BFF) 
Search-service 
Search
service/DOCUMENTATION.md 
Recherche, autocomplétion, 
indexation, tendances 
Products
service 
Panier, commandes, paiement, 
transitions de statut 
Messaging
service 
Products
service/DOCUMENTATION.md 
Orders
service/DOCUMENTATION.md 
Messaging
service/DOCUMENTATION.md 
Assistance
service/DOCUMENTATION.md 
Subscriptions
service/DOCUMENTATION.md 
Favorites
service/DOCUMENTATION.md 
CRUD produits, catégories, avis, 
indexation 
Orders-service 
Messagerie par annonce, WebSocket 
temps réel 
Assistance
service 
Chatbot JSON, tickets, réponses par 
email 
Subscriptions
service 
Abonnements, validation admin, job 
d'expiration 
Favorites
service 
Favoris, anti-doublons 
Notifications
service 
Notifications
service/DOCUMENTATION.md 
Notifications, WebSocket temps réel 
Documents de reference: 
Document 
Description 
cdc.pdf 
Cahier des charges (si présent) 
Cahier-dapi.pdf Cahier regroupant toutes les api utilisées 
6.4 Patterns et conventions 
Structure des services 
Chaque service suit une structure similaire : 
Service/ 
├── server.js           # Point d'entrée, connexion DB 
├── src/ 
│   ├── app.js          # Express, routes, error handler 
│   ├── config/         # env, database, mongodb 
│   
├── controllers/ 
│   ├── middlewares/    # auth, rateLimiter, serviceAuth 
│   ├── routes/ 
│   ├── services/ 
│   └── utils/          # errors 
├── public/             # Interface de test (index.html, test.js) 
├── init.sql ou data/   # Schéma ou données 
├── .env 
└── DOCUMENTATION.md 
Gestion des erreurs 
• Classes d'erreur : BadRequestError, UnauthorizedError, ForbiddenError, 
NotFoundError, etc. 
• Important : Utiliser des classes (extends Error), pas des factory functions. 
Rate limiting 
• En mémoire (Map), par user_id ou ip 
• Fenêtre et max configurable via .env 
Routes internes 
• Préfixe /internal 
• Protection X-Service-Key 
• Utilisées uniquement entre services, jamais par le frontend 

7. MISE A JOUR PRODUITS BACKEND-ONLY ET ROLES (2026-03)
7.1 Règles Home
• Meilleures ventes = agrégation de quantités vendues sur commandes payées.
• Tendances = produits avec le plus de vues.
• Mini prix = tri prix croissant.
• Ventes flash = seulement les produits activés en réduction par vendeur.
• Section flash vide si aucun produit actif.

7.2 Produits et ventes flash
Products-service expose maintenant :
• GET /api/v1/products/top-sellers
• GET /api/v1/products/flash-sales
• PUT /api/v1/products/:id/flash-sale
• DELETE /api/v1/products/:id/flash-sale
La table products inclut :
• is_flash_sale, flash_sale_discount_percent, flash_sale_price, flash_sale_started_at

7.3 Agrégation Orders-service
Nouvelle route interne :
• GET /internal/orders/top-products
Retour :
• [{ productId, quantitySold }] basé sur orders.payment_status = 'paid'

7.4 Auth-service (entrée API, port 3001) 
Proxy public produits : `/api/v1/products/top-sellers` et `/api/v1/products/flash-sales` accessibles côté client via Auth ; les autres règles d’authentification sur les routes produits sont inchangées. 

7.5 Flux vendeur et redirections 
• Seller index « Déposer une annonce » :
  - non connecté -> `/login-client` (redirect=/seller/dashboard)
  - email non vérifié -> `/verify-email` (redirect=/seller/dashboard)
  - sinon -> `/seller/dashboard`
• Redirection post-login selon rôle :
  - admin -> `/admin/dashboard`
  - assistance -> `/assistance/dashboard`
  - vendeur -> `/seller/dashboard`
  - user -> `/account`

8. CLIENT ANGULAR MARKETPLACE, SECRETS ET COHÉRENCE VENDEUR (2026-03)

8.1 Client Angular 
• Application dans `frontend/` (Angular ~21). Point d’entrée API : `API_BASE_URL` dans `frontend/src/app/core/api.constants.ts` vers Auth-service (`/api/v1`). 
• Routes notables : accueil, recherche (query `sellerId`), fiche produit, panier, compte ; boutique publique `boutique/:sellerId` ; espace vendeur avec guards. 
• Fiche produit : lien boutique + « Vendu par » formaté via `formatSellerPublicLabel` (`frontend/src/app/utils/seller-display.ts`) ; pas de bouton « Contacter le vendeur » sur cette page. 
• Footer : « Retour en haut » en faisant défiler `window`, `document.documentElement` et `document.body`. 

8.2 Secrets 
• Fichiers `.env` non versionnés ; copies locales optionnelles sous `Secrets-Danebcys/` (sous-dossiers homonymes des services + `repo/`, `frontend/`), synchronisées avec `.\scripts\sync-secrets-danebcys.ps1`. Voir `Secrets-Danebcys/README.md` et `.gitignore`. 

8.3 Cohérence seller_id / Docker 
• Les `seller_id` des annonces (PostgreSQL `danebcys`) doivent correspondre aux UUID utilisateurs Auth (`auth_service`). Script d’aide : `scripts/assign-orphan-products-to-seller-email.js`. 

8.4 Products-service et libellé vendeur 
• `GET /api/v1/products/seller/:sellerId` enrichit les produits avec `sellerName` (appel Auth `GET /internal/users/:id`) ; champ absent si Auth échoue. 
• `GET /internal/users/:id` est notamment consommé par Products-service pour ce libellé catalogue / boutique.
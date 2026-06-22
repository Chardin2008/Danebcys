# MCD — Modèle conceptuel de données DANEBCYS

Document de synthèse pour **modéliser** la plateforme (Merise / entité-association).  
Les détails d’implémentation proviennent des `DOCUMENTATION.md` des microservices et de `Auth-service/Auth-doc.MD`.

**Version :** 1.0 — alignée sur l’état documenté des services (2026).

---

## 1. Périmètre et principes

### 1.1 Deux familles de stockage

| Technologie | Rôle | Bases / collections usuelles |
|-------------|------|------------------------------|
| **PostgreSQL** | Données relationnelles, transactions | **`auth_service`** (comptes, sessions) et **`danebcys`** (commerce, adresses, commandes) — noms exacts selon `docker-compose` / `init` |
| **MongoDB** | Documents, recherche, logs métiers | Souvent une base nommée **`danebcys`** avec plusieurs **collections** |

Les **clés métier** entre services sont en principe des **UUID** (`users.id` Auth = `seller_id` produits = `user_id` favoris, etc.). Il n’y a **pas** de contrainte de clé étrangère **inter-bases** : la cohérence est **applicative**.

### 1.2 Microservices **sans** persistance BDD projet

| Service | Données |
|---------|---------|
| **pepper-primary** | Secret `PEPPER_VALUE` en mémoire / `.env` uniquement — **hors MCD métier** |

### 1.3 Lecture du MCD

- **Entité** = objet métier stable (ex. *Utilisateur*, *Produit*).
- **Association** = lien nommé avec cardinalités (1,1) (1,n) (0,n)…
- Une **collection MongoDB** peut représenter une entité ou un agrégat dénormalisé (ex. *DocumentRechercheProduit*).

---

## 2. MCD global — entités et associations

### 2.1 Noyau identité & accès (Auth-service → PostgreSQL `auth_service`)

**Entités**

| Entité | Description |
|--------|-------------|
| **Rôle** | Rôles applicatifs (`user`, `vendeur`, `assistance`, `admin`). |
| **Utilisateur** | Compte : identité, auth, rôle, premium, vérifications. |
| **Session** | Session de refresh token (hash), empreinte client, IP, expiration. |
| **VérificationEmail** | Code à 6 chiffres, expiration, consommation. |
| **RéinitialisationMotDePasse** | Code reset mot de passe. |
| **VérificationTéléphone** | Codes / étapes vérif. téléphone (cf. schéma Auth). |

**Associations (résumé)**

- **Rôle** —(0,n)— **contient** —(1,1)— **Utilisateur** : chaque utilisateur a exactement un rôle.
- **Utilisateur** —(0,n)— **ouvre** —(1,1)— **Session** : plusieurs sessions possibles, une session pour un utilisateur.
- **Utilisateur** —(0,n)— **déclenche** —(0,1)— **VérificationEmail** / **RéinitialisationMotDePasse** / **VérificationTéléphone** (selon flux).

**Attributs principaux — Utilisateur** (table `users`)

`id` (UUID), `username`, `email`, `phone`, `password_hash`, `salt`, `role_id`, `premium_level` (enum), `student_proof`, `country`, `first_name`, `last_name`, `email_verified`, `phone_verified`, `deleted`, `created_at`, `updated_at`, `last_login_at`.

**Attributs — Rôle** (`roles`) : `id`, `name`, `description`, horodatage.

**Attributs — Session** (`sessions`) : `id`, `user_id`, `token_hash`, `fingerprint_hash`, `ip_address`, `invalidated`, `expires_at`, `created_at`, `last_used_at`.

---

### 2.2 Profil livraison (Users-service → PostgreSQL `danebcys`)

**Entité**

| Entité | Description |
|--------|-------------|
| **Adresse** | Adresse de livraison / facturation liée à un utilisateur (UUID Auth). |

**Associations**

- **Utilisateur** (Auth, identifiant logique `user_id`) —(0,n)— **possède** —(1,1)— **Adresse** : une adresse référence un `user_id` ; contrainte métier : **au plus une** adresse par défaut par utilisateur (index unique partiel documenté).

**Attributs** (`addresses`) : `id` (UUID), `user_id` (UUID), `street`, `city`, `postal_code`, `country`, `is_default`, `deleted`, `created_at`, `updated_at`.

---

### 2.3 Catalogue & avis (Products-service → PostgreSQL `danebcys`)

**Entités**

| Entité | Description |
|--------|-------------|
| **Catégorie** | Arborescence (catégorie parente / sous-catégorie). |
| **Produit** | Annonce : vendeur, catégorie, prix, stock, vues, flash sale, soft delete. |
| **Avis** | Note 1–5 + commentaire ; un avis par couple (utilisateur, produit). |
| **PromotionAnnonce** | Table `ads_promotions` (promotions associées aux annonces — détail métier selon implémentation). |

**Associations**

- **Catégorie** —(0,n)— **parent** —(0,1)— **Catégorie** (auto-association hiérarchique).
- **Catégorie** —(0,n)— **classe** —(1,1)— **Produit**.
- **Utilisateur** (vendeur, UUID Auth) —(0,n)— **publie** —(1,1)— **Produit** (`seller_id`).
- **Produit** —(0,n)— **reçoit** —(1,1)— **Avis** ; **Utilisateur** —(0,n)— **rédige** —(1,1)— **Avis**.

**Attributs clés — Produit** (non exhaustif, champs documentés) : identifiant UUID, `seller_id`, `category_id`, titre, description, `price`, `stock`, `views_count`, champs **vente flash** (`is_flash_sale`, `flash_sale_discount_percent`, `flash_sale_price`, `flash_sale_started_at`), images, `deleted`, horodatage.

**Attributs — Avis** : `product_id`, `user_id`, `rating`, `comment`, (moyenne dérivée côté API).

---

### 2.4 Panier & commandes (Orders-service → PostgreSQL `danebcys`)

**Entités**

| Entité | Description |
|--------|-------------|
| **LignePanier** | Article réservé dans le panier utilisateur. |
| **Commande** | Commande passée (statuts commande + paiement). |
| **LigneCommande** | Détail quantités / prix figés. |
| **Paiement** | Tentative ou validation paiement (carte simulée, facture, QR). |

**Associations**

- **Utilisateur** —(0,n)— **remplit** —(1,1)— **LignePanier** ; **Produit** —(0,n)— **figure dans** —(1,1)— **LignePanier**.
- **Utilisateur** —(0,n)— **passe** —(1,1)— **Commande**.
- **Commande** —(1,1)— **contient** —(1,n)— **LigneCommande** ; **Produit** —(0,n)— **concerné par** —(1,1)— **LigneCommande**.
- **Commande** —(0,1)— **régle** —(0,1)— **Paiement** (workflow documenté : pending → pending_approval → paid / rejected).

**Attributs documentés**

- `cart_items` : `user_id`, `product_id`, `quantity`, `price_at_add`, `product_title`, …
- `orders` : statuts, `payment_status`, `total_amount`, `user_email`, …
- `order_items` : `order_id`, `product_id`, `quantity`, `price_at_add`
- `payments` : `order_id`, statut, `card_last4`, `card_holder`, `invoice_number`, `invoice_qr_data`, …

---

### 2.5 Index de recherche (Search-service → MongoDB, collection `products_index`)

**Entité (vue document / dénormalisation)**

| Entité logique | Description |
|----------------|-------------|
| **DocumentRechercheProduit** | Copie de travail pour recherche / tendances / filtres (pas la source de vérité produit). |

**Association conceptuelle**

- **Produit** (PostgreSQL) —(1,1)— **est indexé comme** —(0,1)— **DocumentRechercheProduit** (`product_id` = id produit).

**Attributs** (`products_index`) : `product_id`, `title`, `description`, `price`, `stock`, `city`, `country`, `category_id`, `category_name`, `parent_category_id` (recherche / filtres), `seller_id`, `seller_name`, `images`, `views_count`, `deleted`, `created_at`, `updated_at`, `indexed_at`.

---

### 2.6 Favoris (Favorites-service → MongoDB `favorites`)

**Entité**

| Entité | Description |
|--------|-------------|
| **Favori** | Lien utilisateur ↔ annonce produit. |

**Associations**

- **Utilisateur** —(0,n)— **marque** —(1,1)— **Favori** —(1,1)— **sur** —(1,1)— **Produit** (références UUID / id produit).

**Attributs** : `user_id`, `ad_id` (= `product_id`), `created_at` ; **unicité** (`user_id`, `ad_id`).

---

### 2.7 Notifications (Notifications-service → MongoDB `notifications`)

**Entité**

| Entité | Description |
|--------|-------------|
| **Notification** | Message in-app pour un utilisateur. |

**Associations**

- **Utilisateur** —(0,n)— **reçoit** —(1,1)— **Notification**.

**Attributs** : `user_id`, `type`, `message`, `is_read`, `deleted`, `created_at`.

---

### 2.8 Messagerie (Messaging-service → MongoDB `messages`)

**Entité**

| Entité | Description |
|--------|-------------|
| **Message** | Message dans un fil lié à une annonce. |

**Associations**

- **Produit** (référence `ad_id`) —(0,n)— **porte** —(1,n)— **Message**.
- **Utilisateur** (expéditeur / destinataire) participent au fil (`thread_code` déterministe doc : deux utilisateurs + annonce).

**Attributs** : `_id`, `ad_id`, `thread_code`, `sender_id`, `receiver_id`, `content`, `is_read`, `deleted`, `created_at`.

---

### 2.9 Assistance (Assistance-service → MongoDB)

**Entités**

| Entité | Description |
|--------|-------------|
| **TicketSupport** | Ticket utilisateur (statut, fil de messages embarqué). |
| **JournalAdmin** | Trace d’actions admin / inter-services. |

**Associations**

- **Utilisateur** —(0,n)— **ouvre** —(1,1)— **TicketSupport**.
- **Utilisateur** (admin) —(0,n)— **produit** —(1,1)— **JournalAdmin** (selon modèle).

**Attributs — tickets** : `ticket_id`, `user_id`, `subject`, `status`, `messages[]` { sender, content, created_at }, `deleted`, `created_at`, `updated_at`.

**Attributs — admin_logs** : `user_id`, `action`, `details`, `service_name`, `timestamp`.

---

### 2.10 Abonnements premium (Subscriptions-service → MongoDB `subscriptions`)

**Entité**

| Entité | Description |
|--------|-------------|
| **Abonnement** | Demande / cycle d’abonnement premium (états + dates). |

**Associations**

- **Utilisateur** —(0,n)— **souscrit** —(1,1)— **Abonnement** ; synchronisation du niveau premium avec **Utilisateur** (Auth) documentée côté job / validation admin.

**Attributs** : `user_id`, `premium_level`, `previous_premium_level`, `status` (pending, active, expired, rejected), `start_date`, `end_date`, `student_proof`, `notified_2d`, `notified_1d`, `created_at`, `updated_at`.

---

## 3. Fiches par microservice (récapitulatif stockage)

| Microservice | SGBD | Objets principaux |
|--------------|------|-------------------|
| **Auth-service** | PostgreSQL (`auth_service`) | `roles`, `users`, `sessions`, `email_verifications`, `password_resets`, `phone_verifications` |
| **Users-service** | PostgreSQL (`danebcys`) | `addresses` (+ proxies sans table locale : profil Auth, favoris, notif, orders, subscriptions) |
| **Products-service** | PostgreSQL (`danebcys`) | `categories`, `products`, `reviews`, `ads_promotions` |
| **Orders-service** | PostgreSQL (`danebcys`) | `cart_items`, `orders`, `order_items`, `payments` |
| **Search-service** | MongoDB | collection `products_index` |
| **Favorites-service** | MongoDB | collection `favorites` |
| **Notifications-service** | MongoDB | collection `notifications` |
| **Messaging-service** | MongoDB | collection `messages` |
| **Assistance-service** | MongoDB | collections `tickets`, `admin_logs` |
| **Subscriptions-service** | MongoDB | collection `subscriptions` |
| **pepper-primary** | — | Aucune table projet |

---

## 4. Diagramme de synthèse (Mermaid — à ouvrir dans un viewer Markdown)

> Les liens en pointillés sont **logiques** (pas de FK inter-SGBD). Ajustez les libellés dans votre outil Merise (PowerAMC, JMerise, etc.).

```mermaid
erDiagram
  ROLE ||--o{ UTILISATEUR : "role_id"
  UTILISATEUR ||--o{ SESSION : "user_id"
  UTILISATEUR ||--o{ ADRESSE : "user_id"
  UTILISATEUR ||--o{ PRODUIT : "seller_id"
  UTILISATEUR ||--o{ AVIS : "user_id"
  UTILISATEUR ||--o{ LIGNE_PANIER : "user_id"
  UTILISATEUR ||--o{ COMMANDE : "user_id"
  CATEGORIE ||--o{ CATEGORIE : "parent_id"
  CATEGORIE ||--o{ PRODUIT : "category_id"
  PRODUIT ||--o{ AVIS : "product_id"
  PRODUIT ||--o{ LIGNE_PANIER : "product_id"
  PRODUIT ||--o{ LIGNE_COMMANDE : "product_id"
  COMMANDE ||--|{ LIGNE_COMMANDE : "contient"
  COMMANDE ||--o| PAIEMENT : "paiement"
  PRODUIT }o..|| DOC_RECHERCHE : "product_id sync"
  UTILISATEUR ||--o{ FAVORI : "user_id"
  PRODUIT ||--o{ FAVORI : "ad_id"
  UTILISATEUR ||--o{ NOTIFICATION : "user_id"
  UTILISATEUR ||--o{ MESSAGE : "sender ou receiver"
  PRODUIT ||--o{ MESSAGE : "ad_id"
  UTILISATEUR ||--o{ TICKET : "user_id"
  UTILISATEUR ||--o{ ABONNEMENT : "user_id"
```

---

## 5. Poursuite du travail de modélisation

1. **Importer** les entités §2 dans votre outil MCD en renommant selon votre convention (MAJUSCULE / PascalCase).
2. **Matérialiser** les cardinalités exactes sur chaque association (notamment Commande ↔ Paiement selon votre règle métier).
3. **MPD PostgreSQL** : deux schémas ou deux bases (`auth_service` / `danebcys`) — générer les tables à partir des entités §2.1–2.4.
4. **MPD MongoDB** : une collection = une « entité document » ; préciser les index (cf. Search-service DOCUMENTATION pour `products_index`).
5. **Valider** avec les `init.sql` réels de chaque repo lorsqu’ils sont disponibles (source de vérité finale).

---

## 6. Références internes au dépôt

| Fichier | Contenu |
|---------|---------|
| `Auth-service/Auth-doc.MD` | Schéma SQL détaillé Auth |
| `*-service/DOCUMENTATION.md` | Schéma par service |
| `documentation.md` | Vue d’ensemble architecture & données |
| `docs/diagrams/mcd-global.png` | Schéma graphique existant (à comparer / fusionner) |

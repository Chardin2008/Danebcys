# Frontend DANEBCYS — Documentation technique

Application **Angular** (~v21) : client marketplace (acheteurs, vendeurs, admin, assistance). Toutes les requêtes HTTP passent par l’**entrée unique** Auth-service (`API_BASE_URL` → `/api/v1`).

---

## Rôle

- Parcours public : accueil, recherche, fiche produit, panier, boutique vendeur, contact.
- Compte utilisateur : profil, favoris, adresses, notifications, messagerie, commandes, abonnement premium, avis, sécurité.
- Espace vendeur : tableau de bord, annonces, ventes flash, commandes, formule vendeur.
- Administration : dashboard, paiements, abonnements, catégories, utilisateurs (selon rôles).
- Assistance : dashboard dédié (rôle assistance).

---

## Stack

| Élément | Détail |
|--------|--------|
| Framework | Angular 21, TypeScript ~5.9 |
| HTTP | `@angular/common/http` (`HttpClient`) |
| Routing | `@angular/router`, guards fonctionnels |
| Tests | `ng test` (Vitest via Angular CLI) |
| Build | `ng build` → `dist/` |

Le frontend **n’est pas** inclus dans le `docker-compose` du dépôt hub : exécution locale (`ng serve`, port **4200** par défaut).

---

## Démarrage rapide

```bash
npm install
ng serve
```

Build production :

```bash
ng build
```

Voir aussi **[README.md](./README.md)** (prérequis et liens).

---

## Configuration API

| Fichier | Rôle |
|---------|------|
| [`src/app/core/api.constants.ts`](./src/app/core/api.constants.ts) | `API_BASE_URL` (ex. `http://localhost:3001/api/v1`) |

Aucune autre base URL ne doit être codée en dur pour les appels métier : tout transite par Auth (proxy vers Users, Products, Search, Orders, etc.). Référence des endpoints : **`cahier-d-api.md`** à la racine du hub (si le dépôt frontend est seul, dupliquer ou lier la doc API du hub).

---

## Structure du code (`src/app`)

| Dossier / zone | Contenu |
|----------------|---------|
| `pages/` | Écrans routés (account, seller, admin, product, search, …) |
| `components/` | Composants réutilisables (ex. home, footer, layout) |
| `guards/` | `authGuard`, `adminGuard`, `sellerPlanGuard`, `sessionGuard`, etc. |
| `core/` | Constantes API, modèles TypeScript |
| `services/` | Services injectables (ex. `ProductService` — catalogue, recherche, top sellers, flash sales, boutique vendeur) |
| `utils/` | Utilitaires (ex. `seller-display.ts` — `formatSellerPublicLabel`) |

---

## Routes (`app.routes.ts`)

Routes **publiques** (sans `canActivate` ou avec garde session uniquement) :

| Chemin | Composant / rôle |
|--------|-------------------|
| ``, `home` | Accueil |
| `product/:id` | Fiche produit |
| `search` | Recherche (query `sellerId` possible pour filtrer par vendeur) |
| `boutique/:sellerId` | Boutique publique vendeur |
| `login-client`, `login-vendeur` | Connexion |
| `signup-client`, `signup-vendeur` | Inscription |
| `forgot-password`, `reset-password` | Mot de passe |
| `cart` | Panier |
| `contact` | Contact |
| `seller` | Page d’accroche vendeur |
| `seller/subscription` | Formule vendeur (sans `sellerPlanGuard`) |
| `verify-email` | Vérification email (`sessionGuard`) |

Routes **protégées** (extrait — voir le fichier pour la liste complète) :

| Garde(s) typique(s) | Zones |
|---------------------|--------|
| `authGuard` (+ souvent `sellerSubscriptionRequiredGuard`) | `orders`, `orders/:id`, `account` et sous-routes compte |
| `authGuard`, `sellerPlanGuard` | `seller/dashboard`, `seller/ads`, `seller/flash-sales`, `seller/orders` |
| `adminGuard` | `admin/dashboard`, `admin/payments`, `admin/subscriptions`, `admin/categories` |
| `adminOrAssistanceGuard` | `admin/users` |
| `assistanceGuard` | `assistance/dashboard` |

---

## Comportements UX documentés

- **Fiche produit** : lien vers la boutique du vendeur, libellé « Vendu par » formaté avec **`formatSellerPublicLabel`** ; pas de bouton « Contacter le vendeur » sur cette page (la messagerie reste accessible depuis le compte, ex. `account/messaging`).
- **Boutique** : titre accueillant basé sur `sellerName` renvoyé par `GET /products/seller/:sellerId` quand disponible ; sinon repli sur un libellé neutre côté UI.
- **Footer** : action « Retour en haut » en faisant défiler `window`, `document.documentElement` et `document.body` pour un comportement homogène entre navigateurs.

---

## Données catalogue & recherche

- **Home** : `top-sellers` et `flash-sales` via `ProductService` (backend-only, pas de catalogue statique).
- **Recherche** : `ProductService.search()` appelle `GET /search` avec les query params (dont **`sellerId`** si besoin).
- **Boutique** : `getSellerCatalog(sellerId)` → `GET /products/seller/:sellerId` (PostgreSQL côté Products, aligné vendeur / annonces).

Normalisation des objets produit : voir `normalizeProduct` dans [`product.service.ts`](./src/app/services/product.service.ts).

---

## Variables d’environnement & secrets

- Fichier optionnel : **`frontend/.env`** (selon outillage local).
- Copie de référence hors dépôt : **`Secrets-Danebcys/frontend/.env`**, synchronisée depuis la racine du hub avec :

  `.\scripts\sync-secrets-danebcys.ps1`

Ne pas committer de secrets. Voir `Secrets-Danebcys/README.md` sur le hub.

---

## Tests

```bash
ng test
```

---

## Références externes

- [Angular CLI](https://angular.dev/tools/cli)
- Documentation hub : `README.md`, `documentation.md`, `cahier-d-api.md` (à la racine du dépôt d’orchestration, si distinct).

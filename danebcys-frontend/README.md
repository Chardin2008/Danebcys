# DANEBCYS — Frontend (Angular)

Client **marketplace** du monorepo DANEBCYS. Ce dossier remplace le squelette générique Angular CLI par la documentation utile au projet.

**Documentation complète :** **[DOCUMENTATION.md](./DOCUMENTATION.md)** (routes, guards, API, structure du code, UX).

## Prérequis

- **Node.js** (LTS recommandé) et **npm**
- [Angular CLI](https://angular.dev/tools/cli) aligné sur le projet (~v21)

## Installation et exécution

```bash
npm install
ng serve
```

L’application est servie par défaut sur **http://localhost:4200/** et se recharge à chaque modification des sources.

Build production :

```bash
ng build
```

Les artefacts sont générés dans `dist/`.

## API backend

Toutes les requêtes API passent par l’**entrée Auth-service** :

- Fichier : [`src/app/core/api.constants.ts`](./src/app/core/api.constants.ts)
- Constante : `API_BASE_URL` — typiquement `http://localhost:3001/api/v1`

Le frontend **n’est pas** dockerisé dans le `docker-compose.yml` racine : lancez le backend (Docker ou services locaux) puis `ng serve` séparément.

## Variables d’environnement

Si vous utilisez un fichier `frontend/.env` (outils locaux), une copie de référence peut être synchronisée vers `Secrets-Danebcys/frontend/` via le script racine :

```powershell
..\scripts\sync-secrets-danebcys.ps1
```

(voir [`../Secrets-Danebcys/README.md`](../Secrets-Danebcys/README.md)).

## Routes principales (aperçu)

| Zone | Exemples de chemins | Notes |
|------|---------------------|--------|
| Public | `/`, recherche, `/product/:id`, `/cart` | Recherche : query `sellerId` pour filtrer par vendeur |
| Boutique vendeur | `/boutique/:sellerId` | Catalogue public d’un vendeur |
| Compte | `/account`, auth (login, inscription, vérification email) | Guards selon les flux |
| Vendeur | `/seller/...` | Espace dépôt d’annonces, dashboard — **guards** auth + rôle vendeur |

Utilitaires d’affichage vendeur : [`src/app/utils/seller-display.ts`](./src/app/utils/seller-display.ts) (`formatSellerPublicLabel`). Le pied de page peut proposer un « Retour en haut » qui cible `window` ainsi que `document.documentElement` et `document.body` pour un défilement fiable selon les navigateurs.

## Tests

```bash
ng test
```

## Ressources Angular

[Angular CLI — aperçu et référence](https://angular.dev/tools/cli)

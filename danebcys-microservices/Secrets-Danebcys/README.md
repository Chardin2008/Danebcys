# Secrets DANEBCYS

Emplacement local canonique pour les **copies** des fichiers d’environnement (`.env`, etc.). Les **valeurs sensibles ne doivent pas être commitées** ; seuls ce README et la structure des dossiers peuvent l’être.

## Convention

- **Dossier** : `Secrets-Danebcys/` à la racine du monorepo (même nom que dans le script de synchronisation).
- **Un sous-dossier par service** : même nom que dans le dépôt (ex. `Communication-service`, `Auth-service`, `pepper-primary`, …).
- **Communication-service** : dépôt Git [`communication-interne`](https://github.com/angoularaphael/communication-interne).
- **Racine monorepo** : `Secrets-Danebcys/repo/.env` et `Secrets-Danebcys/repo/.env.docker` si vous maintenez ces fichiers à la racine du repo.
- **Frontend** : `Secrets-Danebcys/frontend/.env` si un `.env` existe dans `frontend/`.

## Synchronisation

Depuis la racine du monorepo (PowerShell) :

```powershell
.\scripts\sync-secrets-danebcys.ps1
```

Le script copie chaque `<dossier-service>/.env` existant (ex. `Auth-service/.env`) vers `Secrets-Danebcys/<dossier-service>/.env`, ainsi que `repo/.env`, `repo/.env.docker` et `frontend/.env` lorsqu’ils sont présents.

Ne commitez jamais de vrais secrets : seuls ce README et éventuellement des dossiers vides peuvent être suivis par Git.

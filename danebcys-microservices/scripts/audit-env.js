#!/usr/bin/env node
/**
 * Audit des fichiers .env locaux et des configs Docker.
 *
 * Pour chaque service :
 *  1. Liste les variables requises (extraites depuis `requiredVars` dans `src/config/env.js`).
 *  2. Liste les variables présentes dans le `.env` local (parsing maison KEY=VALUE).
 *  3. Vérifie que les `requiredVars` sont toutes présentes (en local et en Docker).
 *  4. Détecte les variables référencées dans `docker-compose.yml` mais absentes de `.env.docker`.
 *
 * Usage : node scripts/audit-env.js
 * Sortie : code 0 si OK, 1 si au moins un problème détecté.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const SERVICES_NODE = [
  'Auth-service',
  'Users-service',
  'Products-service',
  'Orders-service',
  'Communication-service',
  'Assistance-service'
];
const SERVICES_PEPPER = ['pepper-primary'];

// ─── Helpers ──────────────────────────────────────────────────────────────
function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const out = {};
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function extractRequiredVarsFromEnvJs(svcDir) {
  const envJsPath = path.join(svcDir, 'src', 'config', 'env.js');
  if (!fs.existsSync(envJsPath)) return null;
  const content = fs.readFileSync(envJsPath, 'utf8');
  const m = content.match(/const\s+requiredVars\s*=\s*\[([^\]]+)\]/s);
  if (!m) return [];
  return [...m[1].matchAll(/'([A-Z0-9_]+)'/g)].map((x) => x[1]);
}

// Variables que le service NE référence pas dans requiredVars mais utilise quand même
// via `process.env.X` avec un défaut (ex: PORT, MONGO_URI default localhost…). On les
// considère "souhaitables" mais pas bloquantes pour l'audit.
function listSoftReferencedVars(svcDir) {
  const envJsPath = path.join(svcDir, 'src', 'config', 'env.js');
  if (!fs.existsSync(envJsPath)) return [];
  const content = fs.readFileSync(envJsPath, 'utf8');
  return [...new Set(
    [...content.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((x) => x[1])
  )];
}

// ─── Audit Node services ──────────────────────────────────────────────────
function auditNodeService(name) {
  const dir = path.join(ROOT, name);
  if (!fs.existsSync(dir)) {
    return { name, status: 'MISSING_DIR', issues: [`Dossier ${name}/ introuvable`] };
  }

  const required = extractRequiredVarsFromEnvJs(dir);
  const allReferenced = listSoftReferencedVars(dir);
  const dotenv = parseEnvFile(path.join(dir, '.env'));

  const issues = [];

  if (!dotenv) {
    issues.push('.env local manquant');
  } else {
    const missing = required.filter((k) => !(k in dotenv));
    if (missing.length) issues.push(`.env: variables requises absentes : ${missing.join(', ')}`);

    const obsolete = ['SUBSCRIPTIONS_SERVICE_URL', 'SEARCH_SERVICE_URL', 'FAVORITES_SERVICE_URL', 'NOTIFICATIONS_SERVICE_URL'];
    // NOTIFICATIONS_SERVICE_URL est encore légitime pour les services qui notifient
    // (Auth, Orders, Users, Subs->Users, Communication-self) à condition de pointer 3006.
    const stillObsolete = obsolete.filter((k) => k in dotenv && k !== 'NOTIFICATIONS_SERVICE_URL');
    if (stillObsolete.length) issues.push(`.env: variables obsolètes (services fusionnés) : ${stillObsolete.join(', ')}`);

    // NOTIFICATIONS_SERVICE_URL doit pointer vers 3006 maintenant.
    if (dotenv.NOTIFICATIONS_SERVICE_URL && !/(:3006|communication-service)/.test(dotenv.NOTIFICATIONS_SERVICE_URL)) {
      issues.push(`.env: NOTIFICATIONS_SERVICE_URL pointe encore vers ${dotenv.NOTIFICATIONS_SERVICE_URL} (devrait être :3006 ou communication-service)`);
    }
  }

  return {
    name,
    status: issues.length ? 'KO' : 'OK',
    required,
    referenced: allReferenced,
    presentInDotenv: dotenv ? Object.keys(dotenv) : null,
    issues
  };
}

function auditPepperService(name) {
  const dir = path.join(ROOT, name);
  if (!fs.existsSync(dir)) return { name, status: 'MISSING_DIR', issues: [`Dossier ${name}/ introuvable`] };

  const required = ['SERVICE_KEY', 'PEPPER_VALUE'];
  const dotenv = parseEnvFile(path.join(dir, '.env'));
  const issues = [];

  if (!dotenv) {
    issues.push('.env local manquant');
  } else {
    const missing = required.filter((k) => !(k in dotenv));
    if (missing.length) issues.push(`.env: variables requises absentes : ${missing.join(', ')}`);
  }
  return { name, status: issues.length ? 'KO' : 'OK', required, presentInDotenv: dotenv ? Object.keys(dotenv) : null, issues };
}

// ─── Audit Docker ─────────────────────────────────────────────────────────
function auditDocker() {
  const composePath = path.join(ROOT, 'docker-compose.yml');
  const dockerEnvPath = path.join(ROOT, '.env.docker');

  const composeYaml = fs.existsSync(composePath) ? fs.readFileSync(composePath, 'utf8') : '';
  const dockerEnv = parseEnvFile(dockerEnvPath);

  const referencedInCompose = [...new Set(
    [...composeYaml.matchAll(/\$\{([A-Z0-9_]+)\}/g)].map((x) => x[1])
  )].sort();

  const issues = [];
  if (!dockerEnv) {
    issues.push('.env.docker manquant');
  } else {
    const missing = referencedInCompose.filter((k) => !(k in dockerEnv));
    if (missing.length) issues.push(`.env.docker: variables référencées dans docker-compose.yml mais absentes : ${missing.join(', ')}`);

    const obsolete = ['PEPPER_SERVICE_KEY', 'PEPPER_SECONDARY_SERVICE_KEY', 'PEPPER_SECONDARY_VALUE'];
    const obsoletePresent = obsolete.filter((k) => k in dockerEnv);
    if (obsoletePresent.length) issues.push(`.env.docker: variables obsolètes (double pepper retiré) : ${obsoletePresent.join(', ')}`);
  }
  return { name: '.env.docker', status: issues.length ? 'KO' : 'OK', referencedInCompose, issues };
}

// ─── Run ──────────────────────────────────────────────────────────────────
const results = [
  ...SERVICES_NODE.map(auditNodeService),
  ...SERVICES_PEPPER.map(auditPepperService),
  auditDocker()
];

const pad = (s, n) => String(s).padEnd(n);
console.log('\n=== Audit .env / config par service ===\n');
console.log(pad('Service', 26), pad('Statut', 6), 'Détails');
console.log('-'.repeat(90));
for (const r of results) {
  console.log(pad(r.name, 26), pad(r.status, 6), r.issues.length ? r.issues[0] : 'OK');
  for (const extra of r.issues.slice(1)) {
    console.log(' '.repeat(33), extra);
  }
}

const hasIssue = results.some((r) => r.status !== 'OK');
console.log('\n' + (hasIssue ? 'Au moins un problème détecté.' : 'Toutes les configs sont valides.'));
process.exit(hasIssue ? 1 : 0);

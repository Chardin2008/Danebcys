#!/usr/bin/env node
/**
 * Audit du frontend Angular vs API gateway (Auth-service).
 *
 * Pour chaque appel `${this.apiBase}/<path>` dans frontend/src/, on RECONSTITUE
 * le chemin complet en lisant la déclaration `apiBase = ...` dans chaque
 * fichier (certains services définissent `apiBase = `${API_BASE_URL}/orders``,
 * il faut donc concaténer pour obtenir le path final relatif à la gateway).
 *
 * Vérifications :
 *  1. Tous les top-level préfixes (1er segment) sont proxifiés par la gateway.
 *  2. Pas de référence à un port d'un service supprimé (3003, 3008, 3010).
 *  3. Pas de référence textuelle à un service supprimé.
 *  4. WebSocket : signale si frontend ne consomme PAS le WS unifié (info).
 *  5. API_BASE_URL hardcodé sans environment Angular (info).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FRONT_ROOT = path.join(ROOT, 'frontend', 'src', 'app');
const GATEWAY_ROUTES = path.join(ROOT, 'Auth-service', 'src', 'routes', 'public.routes.js');

function listFiles(dir, ext = '.ts') {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, ext));
    else if (e.name.endsWith(ext)) out.push(p);
  }
  return out;
}

// Lit la déclaration `apiBase` du fichier et renvoie le suffixe absolu sous gateway.
// Ex: `apiBase = API_BASE_URL` → ''
//     `apiBase = `${API_BASE_URL}/orders`` → '/orders'
function extractApiBaseSuffix(content) {
  const m = content.match(/apiBase\s*=\s*([^;]+);/);
  if (!m) return '';
  const expr = m[1].trim();
  if (/^API_BASE_URL$/.test(expr)) return '';
  // Pattern `${API_BASE_URL}/xxx`
  const tpl = expr.match(/\$\{API_BASE_URL\}([\w/-]*)/);
  if (tpl) return tpl[1];
  return '';
}

// Préfixes proxifiés par la gateway.
const gatewayContent = fs.readFileSync(GATEWAY_ROUTES, 'utf8');
const gatewayPrefixes = [...gatewayContent.matchAll(/router\.use\(['"](\/[\w-]+)['"]/g)].map((m) => m[1]);

// Extraction des appels HTTP.
const calls = [];
// Tolère les chaînages avec newlines/espaces entre `this.http` et `.get(...)`.
const httpVerbRegex = /this\.http\s*\.\s*(get|post|put|patch|delete)\b[^`]*?`([^`]+)`/g;

for (const file of listFiles(FRONT_ROOT)) {
  const content = fs.readFileSync(file, 'utf8');
  const baseSuffix = extractApiBaseSuffix(content); // '' or '/orders' etc.

  for (const m of content.matchAll(httpVerbRegex)) {
    const tpl = m[2];
    if (!tpl.includes('${this.apiBase}')) continue;
    // Remplace this.apiBase par le suffixe résolu, puis interpolations -> :param
    let pathStr = tpl.replace(/\$\{this\.apiBase\}/g, baseSuffix);
    pathStr = pathStr.replace(/\$\{[^}]+\}/g, ':param');
    if (!pathStr.startsWith('/')) pathStr = '/' + pathStr;
    const prefixMatch = pathStr.match(/^\/([\w-]+)/);
    if (!prefixMatch) continue;
    calls.push({
      file: path.relative(ROOT, file),
      method: m[1].toUpperCase(),
      prefix: '/' + prefixMatch[1],
      fullPath: pathStr
    });
  }
}

// 1. Préfixes utilisés mais non proxifiés.
const usedPrefixes = [...new Set(calls.map((c) => c.prefix))].sort();
const unsupportedPrefixes = usedPrefixes.filter((p) => !gatewayPrefixes.includes(p));

// 2/3. Références obsolètes.
const obsoletePortRefs = [];
for (const file of listFiles(FRONT_ROOT)) {
  const content = fs.readFileSync(file, 'utf8');
  for (const m of content.matchAll(/localhost:(3003|3008|3010)\b/g)) {
    obsoletePortRefs.push({ file: path.relative(ROOT, file), match: 'localhost:' + m[1] });
  }
  for (const m of content.matchAll(/\b(notifications|search|subscriptions|favorites|messaging)-service\b/g)) {
    obsoletePortRefs.push({ file: path.relative(ROOT, file), match: m[0] });
  }
}

// 4. WebSocket.
let usesWebSocket = false;
for (const file of listFiles(FRONT_ROOT)) {
  const content = fs.readFileSync(file, 'utf8');
  if (/new\s+WebSocket\s*\(/.test(content) || /\bws:\/\//.test(content) || /\bwss:\/\//.test(content)) {
    usesWebSocket = true;
    break;
  }
}

// 5. environment Angular ?
const apiConstants = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'app', 'core', 'api.constants.ts'), 'utf8');
const usesEnvironment = /environment\./.test(apiConstants);
const hardcodedApiBase = /['"`]https?:\/\//.test(apiConstants) && !usesEnvironment;

// ─── Rapport ──────────────────────────────────────────────────────────────
console.log('\n=== Audit frontend ↔ gateway ===\n');

console.log('Préfixes proxifiés par la gateway :');
console.log('  ' + gatewayPrefixes.sort().join(', '));

console.log('\nPréfixes utilisés (résolus avec apiBase suffixe) :');
console.log('  ' + usedPrefixes.join(', '));

const byPrefix = {};
for (const c of calls) byPrefix[c.prefix] = (byPrefix[c.prefix] || 0) + 1;
console.log('\nNombre d\'appels HTTP par préfixe :');
for (const p of usedPrefixes) console.log(`  ${p.padEnd(18)} ${byPrefix[p]}`);

const issues = [];
const infos = [];

if (unsupportedPrefixes.length) {
  issues.push(`Préfixes appelés par le frontend mais NON proxifiés par la gateway : ${unsupportedPrefixes.join(', ')}`);
  console.log('\nDétail des appels non supportés :');
  for (const c of calls.filter((c) => unsupportedPrefixes.includes(c.prefix))) {
    console.log(`  ${c.method} ${c.fullPath}  (${c.file})`);
  }
}

if (obsoletePortRefs.length) {
  issues.push(`Références obsolètes (ports/services supprimés) : ${obsoletePortRefs.length} occurrence(s)`);
  for (const o of obsoletePortRefs.slice(0, 10)) {
    console.log(`    - ${o.file} :: ${o.match}`);
  }
}

if (!usesWebSocket) {
  infos.push('Frontend n\'utilise PAS le WebSocket unifié de Communication-service (push temps réel non consommé). Polling HTTP only.');
}

if (hardcodedApiBase) {
  infos.push('API_BASE_URL est hardcodé dans api.constants.ts (pas d\'environment Angular). À adapter pour Docker/prod.');
}

console.log('\n=== Résultats ===\n');
if (issues.length === 0 && infos.length === 0) {
  console.log('Tout est cohérent.');
} else {
  if (issues.length) {
    console.log('Problèmes (bloquants) :');
    for (const i of issues) console.log('  ✗ ' + i);
  }
  if (infos.length) {
    console.log('Améliorations possibles (non bloquantes) :');
    for (const i of infos) console.log('  • ' + i);
  }
}

process.exit(issues.length === 0 ? 0 : 1);

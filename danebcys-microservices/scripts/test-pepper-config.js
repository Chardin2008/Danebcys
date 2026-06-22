#!/usr/bin/env node
/**
 * Test transverse : vérifie la configuration Docker du pepper unique (pepper-primary).
 *
 * Critères vérifiés :
 *  1. docker-compose.yml référence pepper-primary et PEPPER_PRIMARY_SERVICE_KEY.
 *  2. docker-compose.yml ne référence plus pepper-service ni les variables SECONDARY.
 *  3. .env.docker.example déclare PEPPER_PRIMARY_SERVICE_KEY et PEPPER_PRIMARY_VALUE.
 *  4. Si .env.docker existe localement, les variables pepper sont présentes.
 *
 * Exécuter : node scripts/test-pepper-config.js
 */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

function parseEnv(content) {
  const map = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    map[key] = value;
  }
  return map;
}

test('docker-compose.yml définit pepper-primary', () => {
  const compose = read('docker-compose.yml');
  assert.match(compose, /pepper-primary:/);
  assert.match(compose, /SERVICE_KEY:\s*\$\{PEPPER_PRIMARY_SERVICE_KEY\}/);
});

test('docker-compose.yml ne référence plus pepper-service', () => {
  const compose = read('docker-compose.yml');
  assert.equal(/^\s+pepper-service:/m.test(compose), false);
  assert.equal(/\$\{PEPPER_SECONDARY_SERVICE_KEY\}/.test(compose), false);
  assert.equal(/\$\{PEPPER_SECONDARY_VALUE\}/.test(compose), false);
  assert.equal(/PEPPER_SECONDARY_URL/.test(compose), false);
});

test('Auth-service reçoit PEPPER_PRIMARY_URL et PEPPER_PRIMARY_KEY', () => {
  const compose = read('docker-compose.yml');
  assert.match(compose, /PEPPER_PRIMARY_URL:\s*http:\/\/pepper-primary:3098/);
  assert.match(compose, /PEPPER_PRIMARY_KEY:\s*\$\{PEPPER_PRIMARY_SERVICE_KEY\}/);
});

test('.env.docker.example déclare les variables pepper', () => {
  const example = parseEnv(read('.env.docker.example'));
  assert.ok(example.PEPPER_PRIMARY_SERVICE_KEY, 'PEPPER_PRIMARY_SERVICE_KEY manquante');
  assert.ok(example.PEPPER_PRIMARY_VALUE, 'PEPPER_PRIMARY_VALUE manquante');
  assert.equal('PEPPER_SECONDARY_SERVICE_KEY' in example, false);
  assert.equal('PEPPER_SECONDARY_VALUE' in example, false);
});

test('.env.docker (si présent) définit le pepper', (t) => {
  const envPath = path.join(ROOT, '.env.docker');
  if (!fs.existsSync(envPath)) {
    t.skip('.env.docker absent (normal en CI)');
    return;
  }
  const env = parseEnv(read('.env.docker'));
  assert.ok(env.PEPPER_PRIMARY_SERVICE_KEY, 'PEPPER_PRIMARY_SERVICE_KEY manquante dans .env.docker');
  assert.ok(env.PEPPER_PRIMARY_VALUE, 'PEPPER_PRIMARY_VALUE manquante dans .env.docker');
});

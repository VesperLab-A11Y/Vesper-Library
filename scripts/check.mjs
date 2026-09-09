// Contrôles de contenu pour Vesper Library — Node natif, aucun paquet.
// Usage : node scripts/check.mjs
import { readFileSync } from 'node:fs';

let failures = 0;
function fail(msg) { console.error('✗ ' + msg); failures++; }
function ok(msg) { console.log('✓ ' + msg); }

// 1. fr.json existe et est un JSON valide
let fr;
try {
  fr = JSON.parse(readFileSync(new URL('../i18n/fr.json', import.meta.url), 'utf8'));
  ok('i18n/fr.json : JSON valide');
} catch (e) {
  fail('i18n/fr.json illisible ou JSON invalide : ' + e.message);
  process.exit(1);
}

// 2. Toute clé data-i18n / data-i18n-attr de index.html existe dans fr.ui
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const keys = new Set();
for (const m of html.matchAll(/data-i18n="([^"]+)"/g)) keys.add(m[1]);
for (const m of html.matchAll(/data-i18n-attr="[^":]+:([^"]+)"/g)) keys.add(m[1]);
const missing = [];
for (const k of keys) if (!(k in fr.ui)) missing.push(k);
if (missing.length) fail('clés data-i18n absentes de fr.ui : ' + missing.join(', '));
else ok(keys.size + ' clés data-i18n résolues dans fr.ui');

// 3. components[] : structure et unicité
const comps = fr.components || [];
if (comps.length === 0) fail('fr.components est vide');
const ids = new Set();
for (const c of comps) {
  if (!c.id) { fail('composant sans id'); continue; }
  if (ids.has(c.id)) fail('id de composant en double : ' + c.id);
  ids.add(c.id);
  for (const field of ['category', 'name', 'description', 'snippet']) {
    if (!c[field]) fail(`composant ${c.id} : champ « ${field} » manquant`);
  }
  if (!Array.isArray(c.checks) || c.checks.length === 0) fail(`composant ${c.id} : checks vide`);
  else for (const ck of c.checks) if (!ck.sc || !ck.text) fail(`composant ${c.id} : check sans sc/text`);
  if (!Array.isArray(c.refs) || c.refs.length === 0) fail(`composant ${c.id} : refs vide`);
  if (!(c.category in fr.categories)) fail(`composant ${c.id} : catégorie inconnue « ${c.category} »`);
}
if (!failures) ok(comps.length + ' composant(s) contrôlé(s)');

// 4. Cible finale : 29 composants (avertissement seulement tant que < 29)
if (comps.length !== 29) console.warn('⚠ ' + comps.length + '/29 composants (cible non atteinte)');

// 5. Aucune ressource tierce dans style.css (polices auto-hébergées, cf. vesperlab.dev)
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
if (/@import\s+url\(\s*['"]?https?:/i.test(css) || /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(css)) {
  fail('style.css : requête tierce détectée (Google Fonts ?) — les polices doivent être auto-hébergées');
} else {
  ok('style.css : aucune ressource tierce');
}

// 6. Tous les .woff2 référencés par style.css existent dans assets/fonts/
const fontRefs = [...css.matchAll(/url\(\s*['"]?(assets\/fonts\/[^'")]+\.woff2)['"]?\s*\)/g)].map(m => m[1]);
const missingFonts = fontRefs.filter(rel => {
  try { readFileSync(new URL('../' + rel, import.meta.url)); return false; } catch { return true; }
});
if (missingFonts.length) fail('polices absentes : ' + missingFonts.join(', ') + ' — lance `node scripts/fetch-fonts.mjs`');
else if (fontRefs.length) ok(fontRefs.length + ' fichier(s) .woff2 référencé(s) présent(s)');

// 7. Si en.json existe : mêmes clés ui et mêmes id de composants que fr.json
try {
  const en = JSON.parse(readFileSync(new URL('../i18n/en.json', import.meta.url), 'utf8'));
  const frUi = Object.keys(fr.ui).sort().join(',');
  const enUi = Object.keys(en.ui || {}).sort().join(',');
  if (frUi !== enUi) fail('i18n/en.json : clés ui différentes de fr.json');
  else ok('i18n/en.json : clés ui alignées sur fr.json');
  const frIds = comps.map(c => c.id).join(',');
  const enIds = (en.components || []).map(c => c.id).join(',');
  if (frIds !== enIds) fail('i18n/en.json : id ou ordre des composants différents de fr.json');
  else ok('i18n/en.json : ' + (en.components || []).length + ' composants, id et ordre alignés');
} catch (e) {
  if (e.code !== 'ENOENT') console.warn('⚠ i18n/en.json : ' + e.message);
}

process.exit(failures ? 1 : 0);

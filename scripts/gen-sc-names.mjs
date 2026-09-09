// Génère assets/wcag-sc-names.json : pour chaque numéro de critère WCAG utilisé
// dans i18n/fr.json (checks[].sc), la paire { fr: name_fr, en: name } tirée de
// la base bilingue partagée du Toolkit (assets/wcag22-public.json).
//
// La table est affichée à côté de chaque point à vérifier, dans la langue active.
//
// Usage :
//   node scripts/gen-sc-names.mjs [chemin/vers/wcag22-public.json]
// Défaut : ../vesper-toolkit/assets/wcag22-public.json (dépôts voisins sur le Bureau).
import { readFileSync, writeFileSync } from 'node:fs';

const DEFAULT_SRC = new URL('../../vesper-toolkit/assets/wcag22-public.json', import.meta.url);
const src = process.argv[2] ? new URL('file://' + process.argv[2]) : DEFAULT_SRC;

let wcag;
try {
  wcag = JSON.parse(readFileSync(src, 'utf8'));
} catch (e) {
  console.error('✗ base WCAG introuvable : ' + src.pathname + '\n  ' + e.message);
  process.exit(1);
}

const fr = JSON.parse(readFileSync(new URL('../i18n/fr.json', import.meta.url), 'utf8'));
const byId = new Map(wcag.map(c => [c.id, c]));

const scs = new Set();
for (const c of fr.components) for (const ck of c.checks) scs.add(ck.sc);

const sorted = [...scs].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const missing = sorted.filter(sc => !byId.has(sc));
if (missing.length) {
  console.error('✗ critères absents de la base : ' + missing.join(', '));
  process.exit(1);
}

const table = {};
for (const sc of sorted) {
  const c = byId.get(sc);
  table[sc] = { fr: c.name_fr, en: c.name };
}

const json =
  '{\n' +
  '  "_comment": "Table sc -> nom du critere WCAG (FR/EN), derivee de vesper-toolkit/assets/wcag22-public.json. Affichee a cote de chaque point a verifier. Regenerer : node scripts/gen-sc-names.mjs",\n' +
  JSON.stringify(table, null, 2).slice(2);

writeFileSync(new URL('../assets/wcag-sc-names.json', import.meta.url), json + '\n');
console.log('✓ assets/wcag-sc-names.json — ' + sorted.length + ' critères');

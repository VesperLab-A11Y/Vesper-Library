# Vesper Library

Bibliothèque pédagogique de composants d'interface accessibles : pour chaque composant, une
démo à essayer au lecteur d'écran, un snippet de code de référence, et la liste des points
WCAG à vérifier pendant un audit — avec, sous chaque point, le nom du critère WCAG
correspondant (FR/EN).

Page unique, statique, sans dépendance ni étape de build. **Bilingue français / anglais**
(bascule instantanée, contenu inclus). Polices auto-hébergées : **aucune requête tierce**.

Un **Mode Rapport** révèle des cases de sélection : cocher des composants et leurs
non-conformités WCAG permet d'exporter une annexe d'audit (JSON, CSV, PDF) et un fichier
de **constats à importer dans Vesper Auditor**.

## Développement local

La page charge ses textes via `fetch('i18n/*.json')`, donc elle doit être servie en HTTP
(un simple `file://` bloque `fetch`) :

```bash
python3 -m http.server 8000
# puis http://localhost:8000/
```

## Vérifications

```bash
node scripts/check.mjs        # i18n, structure des composants, ressources tierces, polices
node scripts/gen-sc-names.mjs # régénère assets/wcag-sc-names.json depuis la base WCAG du Toolkit
node scripts/fetch-fonts.mjs  # (re)télécharge les .woff2 Noto depuis Fontsource (pinné 5.3.0)
```

## Déploiement

Cible : GitHub Pages sur `VesperLab-A11Y/Vesper-Library`
→ `https://VesperLab-A11Y.github.io/Vesper-Library/`.

Rien à compiler : `git push` de la branche `main`, puis activer Pages (branche `main`,
dossier racine).

## Structure

| Chemin | Rôle |
|---|---|
| `index.html` | Structure de la page |
| `style.css` | Jetons du design system Vesper Lab V2 (alignés sur vesperlab.dev) + styles + `@media print` |
| `app.js` | i18n, recherche/filtre, démos, Mode Rapport, exports, thème, pont Auditor |
| `i18n/fr.json`, `i18n/en.json` | Tous les textes (UI, catégories, 29 composants, démos) |
| `assets/fonts/` | Noto Serif / Sans / Sans Mono en `.woff2` (auto-hébergées) |
| `assets/wcag-sc-names.json` | Table `sc → { fr, en }` des critères, dérivée du Toolkit |
| `assets/` | Logo, favicons, média de démo |
| `scripts/` | `check.mjs`, `gen-sc-names.mjs`, `fetch-fonts.mjs` |
| `prototype/` | Prototype d'origine, référence locale (non versionné) |

## Format du pont vers Vesper Auditor

Le bouton « Constats → Auditor (JSON) » produit une charge plate :

```json
{
  "generator": "Vesper Library",
  "format": "vesper-library-findings",
  "lang": "fr",
  "client": "…", "url": "…", "date": "AAAA-MM-JJ",
  "findings": [
    { "zone": "<nom du composant> — <Zone>", "sc": "1.3.1",
      "problem": "<libellé de la case cochée>", "fix": "<Note>",
      "severity": "", "impact": "" }
  ]
}
```

Un objet par (composant inclus × case WCAG cochée). Côté Auditor, `importSonar()` détecte
`format: "vesper-library-findings"` : chaque entrée devient un constat `status: "À vérifier"`,
dans la langue du fichier, gravité et impact à compléter.

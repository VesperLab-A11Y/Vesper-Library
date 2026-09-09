# Vesper Library

## English

Educational library of accessible UI components. For each component: a live demo
to try with assistive technology, a reference code snippet, and a checklist of
points to verify during an audit. Each point is paired with the name of the
matching WCAG 2.2 criterion (EN/FR).

One self-contained static page, no dependencies, no build step. **Bilingual,
English and French**: the language switch translates the content, not just the
interface. Self-hosted fonts, **no third-party requests**.

**Report Mode** adds checkboxes: mark the components and the WCAG points they
fail on the audited site, then export an audit annex (JSON, CSV, PDF).

### Deployment

Published on VesperLab's site: <https://library.vesperlab.dev/>

### Local development

The page loads its text with `fetch('i18n/*.json')`, so it must be served over
HTTP. Opened directly (`file://`), it stays blank.

```bash
python3 -m http.server 8000
# then http://localhost:8000/
```

### Structure

| Path | Role |
|---|---|
| `index.html` | Page structure |
| `style.css` | Vesper Lab V2 design tokens (aligned with vesperlab.dev) + styles + `@media print` |
| `app.js` | i18n, search/filter, demos, Report Mode, exports, theme, Auditor bridge |
| `i18n/fr.json`, `i18n/en.json` | All text (UI, categories, 29 components, demos) |
| `assets/fonts/` | Noto Serif / Sans / Sans Mono as self-hosted `.woff2` |
| `assets/wcag-sc-names.json` | `sc → { fr, en }` table of WCAG criterion names, generated from the Vesper Toolkit dataset |
| `assets/` | Logo, favicons, demo media |
| `scripts/` | `check.mjs`, `gen-sc-names.mjs`, `fetch-fonts.mjs` |
| `prototype/` | Original prototype, local reference, not tracked |

### Contact

Found an accessibility barrier, a bug, or a translation error? Open an issue or
write to contact@vesperlab.dev.

If my work is useful to you, you can
[buy me a coffee](https://buymeacoffee.com/vesperlab).

## Français

Bibliothèque pédagogique de composants d'interface accessibles. Pour chaque
composant : une démo à essayer au lecteur d'écran, un snippet de code de
référence, et la liste des points à vérifier pendant un audit. Sous chaque
point, le nom du critère WCAG 2.2 correspondant (FR/EN).

Page unique, statique, sans dépendance ni étape de build. **Bilingue français /
anglais** : la bascule traduit aussi le contenu, pas seulement l'interface.
Polices auto-hébergées, **aucune requête tierce**.

Le **Mode Rapport** révèle des cases à cocher : marquer les composants et leurs
points WCAG non conformes sur le site audité permet d'exporter une annexe
d'audit (JSON, CSV, PDF).

### Déploiement

Publié sur le site de VesperLab : <https://library.vesperlab.dev/>

### Développement local

La page charge ses textes via `fetch('i18n/*.json')` : elle doit donc être
servie en HTTP. Ouverte directement (`file://`), elle reste blanche.

```bash
python3 -m http.server 8000
# puis http://localhost:8000/
```

### Structure

| Chemin | Rôle |
|---|---|
| `index.html` | Structure de la page |
| `style.css` | Jetons du design system Vesper Lab V2 (alignés sur vesperlab.dev) + styles + `@media print` |
| `app.js` | i18n, recherche/filtre, démos, Mode Rapport, exports, thème, pont Auditor |
| `i18n/fr.json`, `i18n/en.json` | Tous les textes (UI, catégories, 29 composants, démos) |
| `assets/fonts/` | Noto Serif / Sans / Sans Mono en `.woff2` auto-hébergés |
| `assets/wcag-sc-names.json` | Table `sc → { fr, en }` des noms de critères WCAG, dérivée du jeu de données Vesper Toolkit |
| `assets/` | Logo, favicons, média de démo |
| `scripts/` | `check.mjs`, `gen-sc-names.mjs`, `fetch-fonts.mjs` |
| `prototype/` | Prototype d'origine, référence locale, non versionné |

### Contact

Une barrière d'accessibilité, un bug ou une erreur de traduction ? Ouvrez une
issue ou écrivez à contact@vesperlab.dev.

Si mon travail vous est utile, vous pouvez
[financer mon apport en caféine](https://buymeacoffee.com/vesperlab).

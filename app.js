(function () {
  'use strict';

  /* ============================================================
     Helpers
     ============================================================ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function lsGet(key) { try { return localStorage.getItem('vesperlab-library:' + key); } catch (e) { return null; } }
  function lsSet(key, val) { try { localStorage.setItem('vesperlab-library:' + key, val); } catch (e) {} }
  function lsDel(key) { try { localStorage.removeItem('vesperlab-library:' + key); } catch (e) {} }

  /* ============================================================
     État
     ============================================================ */
  var state = { lang: 'fr', dict: null, theme: 'dark', catFilter: '', scNames: {} };

  /* renderComponents est défini en Task 3 ; le var hoisting le rend visible ici. */
  var renderComponents;

  /* ============================================================
     i18n — chargement et application
     ============================================================ */
  function detectLang() {
    // ?lang=fr|en dans l'URL prime sur la préférence enregistrée : permet à un site tiers
    // (le Toolkit, en anglais) de renvoyer directement vers la bonne langue sans surprise.
    var urlMatch = /[?&]lang=(fr|en)\b/.exec(location.search);
    if (urlMatch) return urlMatch[1];
    var saved = lsGet('lang');
    if (saved === 'fr' || saved === 'en') return saved;
    return (navigator.language || '').toLowerCase().indexOf('fr') === 0 ? 'fr' : 'en';
  }

  function loadDict(lang) {
    /* no-cache : le navigateur revalide le dictionnaire, jamais de textes périmés après une mise à jour */
    return fetch('i18n/' + lang + '.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('i18n ' + lang + ' : ' + r.status);
      return r.json();
    });
  }

  /* Remplit tout [data-i18n] (texte) et [data-i18n-attr="attr:clé"] (attribut). */
  function applyStaticI18n(dict) {
    all('[data-i18n]').forEach(function (el) {
      var val = dict.ui[el.getAttribute('data-i18n')];
      if (val != null) el.textContent = val;
    });
    all('[data-i18n-attr]').forEach(function (el) {
      var parts = el.getAttribute('data-i18n-attr').split(':');
      var attr = parts[0], key = parts[1];
      var val = dict.ui[key];
      if (val != null) el.setAttribute(attr, val);
    });
  }

  function setLang(lang) {
    return loadDict(lang).then(function (dict) {
      state.lang = lang;
      state.dict = dict;
      state.dicts = state.dicts || {};
      state.dicts[lang] = dict;
      applyStaticI18n(dict);
      if (typeof renderComponents === 'function') renderComponents();
      document.documentElement.lang = lang;
      var btn = $('#lang-toggle');
      if (btn) btn.textContent = (lang === 'fr') ? 'English' : 'Français';
      document.title = dict.ui.pageTitle + ' — Vesper Library';
      lsSet('lang', lang);
      if (window.VesperNav) window.VesperNav.setLang(lang);
    });
  }

  /* ============================================================
     Amorçage
     ============================================================ */
  /* Table sc → nom de critère (FR/EN). Chargée une fois ; l'échec est non bloquant
     (les points s'affichent alors sans le nom du critère). Générée par
     scripts/gen-sc-names.mjs depuis la base WCAG bilingue du Toolkit. */
  function loadScNames() {
    return fetch('assets/wcag-sc-names.json')
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (t) {
        delete t._comment;
        state.scNames = t;
        if (typeof renderComponents === 'function') renderComponents();
      })
      .catch(function () { /* silencieux */ });
  }

  function boot() {
    var wanted = detectLang();
    setLang(wanted).catch(function () {
      /* Repli silencieux sur fr si la langue demandée ne charge pas. */
      if (wanted !== 'fr') return setLang('fr');
    });
    loadScNames();

    var lb = $('#lang-toggle');
    if (lb) lb.addEventListener('click', function () {
      setLang(state.lang === 'fr' ? 'en' : 'fr').catch(function () { setLang('fr'); });
    });

    // La pastille de langue de l'en-tête partagé : on change de langue sans recharger la page.
    document.addEventListener('vesper-nav:lang', function (e) {
      e.preventDefault();
      var u = new URL(location.href); u.searchParams.set('lang', e.detail.lang);
      history.replaceState(null, '', u.search + u.hash);
      setLang(e.detail.lang).catch(function () { setLang('fr'); });
    });

    wireSearch();
    initReportMode();
  }

  if (document.readyState !== 'loading') boot();
  else document.addEventListener('DOMContentLoaded', boot);

  /* ============================================================
     Rendu des composants
     ============================================================ */
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* Composants mis en avant dans le sommaire (dans cet ordre). */
  var TOC_IDS = ['accordion', 'tabs', 'button', 'textfield', 'combobox', 'dialog', 'menu', 'alert', 'table', 'video'];

  renderComponents = function () {
    var dict = state.dict;
    if (!dict) return;
    var main = $('#main-content');
    all('.cat-block', main).forEach(function (b) { b.remove(); });

    var order = [];
    var byCat = {};
    dict.components.forEach(function (c) {
      if (!byCat[c.category]) { byCat[c.category] = []; order.push(c.category); }
      byCat[c.category].push(c);
    });

    order.forEach(function (cat) {
      var block = document.createElement('div');
      block.className = 'cat-block';

      var h2 = document.createElement('h2');
      h2.className = 'cat-title';
      h2.id = 'cat-' + cat;
      h2.textContent = dict.categories[cat] || cat;
      block.appendChild(h2);

      byCat[cat].forEach(function (c) {
        var sec = document.createElement('section');
        sec.className = 'pattern';
        sec.id = 'p-' + c.id;
        sec.setAttribute('data-terms', c.terms || '');
        sec.setAttribute('data-cat', cat);

        var checksHtml = (c.checks || []).map(function (ck, i) {
          /* Nom du critère WCAG (base bilingue partagée), affiché sous le libellé
             du point, dans la langue active. Absent si le sc n'est pas dans la table. */
          var scEntry = state.scNames[ck.sc];
          var scName = scEntry ? (scEntry[state.lang] || scEntry.en || scEntry.fr) : '';
          var scNameHtml = scName
            ? '<span class="sc-name">' + escapeHtml(dict.ui.criterionName || 'WCAG') +
              ' ' + escapeHtml(ck.sc) + ' — ' + escapeHtml(scName) + '</span>'
            : '';
          return '<li><span class="sc">' + escapeHtml(ck.sc) + '</span>' +
                 '<input type="checkbox" id="wc-' + c.id + '-' + i + '">' +
                 '<label for="wc-' + c.id + '-' + i + '">' + ck.text + '</label>' +
                 scNameHtml + '</li>';
        }).join('');

        var refsHtml = (c.refs || []).map(function (r) {
          return '<a href="' + r.url + '" target="_blank" rel="noopener">' + escapeHtml(r.label) + '</a>';
        }).join(' ');

        /* Contrôles Mode Rapport (présents dans le DOM, masqués hors Mode Rapport par la CSS) */
        var legend = (dict.ui.reportCtlLegend || 'Rapport — {name}').replace('{name}', escapeHtml(c.name));
        var reportCtl =
          '<fieldset class="report-ctl">' +
          '<legend class="visually-hidden">' + legend + '</legend>' +
          '<label class="report-include"><input type="checkbox" id="ri-' + c.id + '"> ' +
          escapeHtml(dict.ui.includeInReport) + '</label>' +
          '<div class="report-fields" hidden>' +
          '<label>' + escapeHtml(dict.ui.zoneLabel) +
          '<input type="text" id="rz-' + c.id + '" placeholder="' + escapeHtml(dict.ui.zonePlaceholder) + '"></label>' +
          '<label>' + escapeHtml(dict.ui.noteLabel) +
          '<textarea id="rn-' + c.id + '" placeholder="' + escapeHtml(dict.ui.notePlaceholder) + '"></textarea></label>' +
          '</div></fieldset>';

        sec.innerHTML =
          '<span class="cat">' + escapeHtml(dict.categories[cat] || cat) + '</span>' +
          '<h3>' + escapeHtml(c.name) + '</h3>' + reportCtl +
          '<p class="desc">' + c.description + '</p>' +
          '<div class="demo-box" data-demo="' + c.id + '"></div>' +
          '<details class="vl-drop"><summary><code>&lt;/&gt;</code> ' + escapeHtml(dict.ui.seeCode) +
            '</summary><pre class="code"><code>' + escapeHtml(c.snippet) + '</code></pre></details>' +
          '<details class="vl-drop"><summary><code>WCAG</code> ' + escapeHtml(dict.ui.checksSummary) +
            ' (' + (c.checks || []).length + ')</summary><ul class="wcag-list">' + checksHtml + '</ul></details>' +
          '<div class="src-links">' + escapeHtml(dict.ui.refs) + ' : ' + refsHtml + '</div>';

        block.appendChild(sec);
      });

      main.appendChild(block);
    });

    renderToc();
    if (typeof restoreChecks === 'function') restoreChecks();   /* Task 6 */
    if (typeof wireChecks === 'function') wireChecks();          /* Task 6 */
    if (typeof restoreReportCtl === 'function') restoreReportCtl(); /* Phase 2 */
    if (typeof wireReportCtl === 'function') wireReportCtl();       /* Phase 2 */
    if (typeof mountDemos === 'function') mountDemos();          /* Task 5 */
    if (typeof renderFilters === 'function') renderFilters();    /* Task 7 */
    if (typeof applyFilter === 'function') applyFilter();        /* Task 6/7 */
  };

  function renderToc() {
    var nav = $('nav.toc');
    if (!nav || !state.dict) return;
    nav.innerHTML = '';
    TOC_IDS.forEach(function (id) {
      var c = state.dict.components.filter(function (x) { return x.id === id; })[0];
      if (!c) return;
      var a = document.createElement('a');
      a.href = '#p-' + id;
      a.textContent = c.name;
      nav.appendChild(a);
    });
  }

  /* ============================================================
     Démos interactives (HTML + comportements repris du prototype)
     ============================================================
     i18n : DEMOS (HTML) et DEMO_STR (libellés injectés dynamiquement) sont la
     version française de référence, testée au lecteur d'écran en Phase 1.
     i18n/<lang>.json peut fournir « demos » (HTML par composant) et
     « demoStrings » (libellés dynamiques) qui priment pour la langue active.
     Voir mountDemos() et les helpers dstr() / dplural(). */

  /* Libellés des démos injectés par le JS (erreurs, annonces de tri, etc.).
     Clé « xxx|yyy » = pluriel : xxx si n === 1, yyy sinon ; {n}/{v}/{col} = variables. */
  var DEMO_STR = {
    tfRequired: "L’adresse e-mail est obligatoire : saisis-la pour continuer.",
    tfInvalid: "Adresse e-mail invalide : il manque le caractère @.",
    comboAvailable: "{n} résultat disponible|{n} résultats disponibles",
    searchFound: "{n} résultat trouvé.|{n} résultats trouvés.",
    alertSaved: "● Audit enregistré à {time}.",
    alertFailed: "◆ Échec de l’enregistrement : vérifiez votre connexion.",
    sortedAsc: "Trié par {col}, ordre croissant.",
    sortedDesc: "Trié par {col}, ordre décroissant.",
    carPause: "⏸ Pause",
    carResume: "▶ Reprendre",
    audioPause: "⏸ Pause",
    audioPlay: "▶ Jouer le son de test",
    audioPlaying: "Lecture en cours",
    audioStopped: "Pause",
    audioUnavailable: "Web Audio indisponible dans ce navigateur.",
    timeLocale: "fr-FR"
  };

  /* Résout un libellé de démo dans la langue active, avec repli FR. */
  function dstr(key, vars) {
    var over = (state.dict && state.dict.demoStrings) || {};
    var s = (over[key] != null) ? over[key] : (DEMO_STR[key] || '');
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }
  /* Variante pluriel : « un|autre » scindé sur « | », {n} substitué. */
  function dplural(key, n) {
    var over = (state.dict && state.dict.demoStrings) || {};
    var raw = (over[key] != null) ? over[key] : (DEMO_STR[key] || '');
    var parts = raw.split('|');
    /* FR : 0 et 1 au singulier. EN : la forme « autre » couvre 0 (0 results). */
    var one = (state.lang === 'en') ? (n === 1) : (n <= 1);
    return (one ? parts[0] : (parts[1] || parts[0])).split('{n}').join(n);
  }

  var DEMOS = {
    skiplink:
      '<p style="font-size:.9rem;color:var(--muted);margin:0 0 12px;">Placez le focus dans la zone ci-dessous puis appuyez sur Tab :</p>' +
      '<div style="position:relative;overflow:hidden;border:1px dashed var(--line);border-radius:8px;padding:16px;min-height:80px;">' +
      '<a href="#demo-skip-target" class="demo-skiplink">Aller au contenu</a>' +
      '<button type="button" class="demo-btn secondary">Lien de navigation 1</button> ' +
      '<button type="button" class="demo-btn secondary">Lien de navigation 2</button>' +
      '<p id="demo-skip-target" tabindex="-1" style="margin-top:14px;font-size:.9rem;">Contenu principal atteint.</p></div>',
    tabs:
      '<div role="tablist" aria-label="Blocs de formation" class="tablist">' +
      '<button role="tab" id="tab1-1" aria-selected="true" aria-controls="tp1-1" tabindex="0">Bloc 1</button>' +
      '<button role="tab" id="tab1-2" aria-selected="false" aria-controls="tp1-2" tabindex="-1">Bloc 2</button>' +
      '<button role="tab" id="tab1-3" aria-selected="false" aria-controls="tp1-3" tabindex="-1">Bloc 3</button></div>' +
      '<div role="tabpanel" id="tp1-1" aria-labelledby="tab1-1" tabindex="0" class="tabpanel">Fondamentaux Deque University.</div>' +
      '<div role="tabpanel" id="tp1-2" aria-labelledby="tab1-2" tabindex="0" class="tabpanel" hidden>Préparation IAAP.</div>' +
      '<div role="tabpanel" id="tp1-3" aria-labelledby="tab1-3" tabindex="0" class="tabpanel" hidden>Examen.</div>',
    breadcrumb:
      '<nav aria-label="Fil d’Ariane"><ol class="breadcrumb">' +
      '<li><a href="#p-breadcrumb">Accueil</a></li>' +
      '<li><a href="#p-breadcrumb">Audits</a></li>' +
      '<li><a href="#p-breadcrumb" aria-current="page">Client A</a></li></ol></nav>',
    navtree:
      '<nav aria-label="Navigation du site" class="navtree"><ul>' +
      '<li><a href="#p-navtree">Accueil</a></li>' +
      '<li><button type="button" class="navtree-toggle" aria-expanded="false" aria-controls="nt-sub1">Services</button>' +
      '<ul id="nt-sub1" hidden><li><a href="#p-navtree">Audits</a></li><li><a href="#p-navtree">Formation</a></li></ul></li>' +
      '<li><a href="#p-navtree">Contact</a></li></ul></nav>',
    pagination:
      '<nav aria-label="Pagination des résultats"><ul class="pagination">' +
      '<li><a href="#p-pagination" aria-label="Page précédente">‹</a></li>' +
      '<li><a href="#p-pagination" aria-label="Page 1">1</a></li>' +
      '<li><a href="#p-pagination" aria-current="page" aria-label="Page 2, page courante">2</a></li>' +
      '<li><a href="#p-pagination" aria-label="Page 3">3</a></li>' +
      '<li><a href="#p-pagination" aria-label="Page suivante">›</a></li></ul></nav>',
    stepper:
      '<nav aria-label="Progression de l’audit"><ol class="stepper">' +
      '<li><span class="step-done" aria-hidden="true">✓</span> Cadrage <span class="visually-hidden">(étape terminée)</span></li>' +
      '<li><span class="step-done" aria-hidden="true">✓</span> Panel de pages <span class="visually-hidden">(étape terminée)</span></li>' +
      '<li aria-current="step"><span class="step-now" aria-hidden="true">●</span> Tests <span class="visually-hidden">(étape en cours)</span></li>' +
      '<li><span class="step-todo" aria-hidden="true">○</span> Restitution <span class="visually-hidden">(étape à venir)</span></li></ol></nav>',
    accordion:
      '<div class="acc" id="acc1">' +
      '<h4 class="acc-h"><button type="button" class="acc-trigger" id="acc1-t1" aria-expanded="true" aria-controls="acc1-p1">Qu’est-ce que le CPACC ?</button></h4>' +
      '<div id="acc1-p1" class="acc-panel" role="region" aria-labelledby="acc1-t1">Certification IAAP couvrant les fondamentaux : handicap, normes légales, technologies d’assistance.</div>' +
      '<h4 class="acc-h"><button type="button" class="acc-trigger" id="acc1-t2" aria-expanded="false" aria-controls="acc1-p2">Qu’est-ce que le WAS ?</button></h4>' +
      '<div id="acc1-p2" class="acc-panel" role="region" aria-labelledby="acc1-t2" hidden>Certification IAAP centrée sur les compétences techniques : HTML, CSS, ARIA, JavaScript.</div>' +
      '<h4 class="acc-h"><button type="button" class="acc-trigger" id="acc1-t3" aria-expanded="false" aria-controls="acc1-p3">Qu’est-ce que l’ADS ?</button></h4>' +
      '<div id="acc1-p3" class="acc-panel" role="region" aria-labelledby="acc1-t3" hidden>Certification IAAP orientée conception d’interfaces et de contenus accessibles.</div></div>',
    disclosure:
      '<details class="demo-details"><summary>Version native &lt;details&gt; / &lt;summary&gt;</summary>' +
      '<p style="margin:10px 0 0;font-size:.9rem;">Aucun JavaScript. Le navigateur gère l’état, le clavier et l’annonce au lecteur d’écran.</p></details>' +
      '<div style="margin-top:14px;"><button type="button" class="demo-btn secondary" id="disc-btn" aria-expanded="false" aria-controls="disc-panel">Version ARIA équivalente</button>' +
      '<div id="disc-panel" hidden style="margin-top:10px;font-size:.9rem;padding:10px;border:1px solid var(--line-soft);border-radius:6px;">Utile quand le style natif ne suffit pas ou que l’animation doit être contrôlée.</div></div>',
    textfield:
      '<div style="max-width:340px;">' +
      '<label for="tf-mail" class="demo-label">Adresse e-mail <span aria-hidden="true">*</span><span class="visually-hidden">(obligatoire)</span></label>' +
      '<p id="tf-help" class="demo-help">Format attendu : prenom@domaine.fr</p>' +
      '<input type="email" id="tf-mail" class="demo-input" required autocomplete="email" aria-describedby="tf-help tf-err" aria-invalid="false">' +
      '<p id="tf-err" class="demo-err" role="alert"></p>' +
      '<button type="button" class="demo-btn secondary" id="tf-check" style="margin-top:10px;">Valider</button></div>',
    checkbox:
      '<fieldset class="demo-fieldset"><legend>Blocs à valider</legend>' +
      '<label class="demo-check"><input type="checkbox" id="cb-all"> Tous les blocs</label>' +
      '<div style="margin-left:22px;">' +
      '<label class="demo-check"><input type="checkbox" class="cb-child"> Bloc 1</label>' +
      '<label class="demo-check"><input type="checkbox" class="cb-child"> Bloc 2</label>' +
      '<label class="demo-check"><input type="checkbox" class="cb-child"> Bloc 3</label></div></fieldset>',
    radio:
      '<fieldset class="demo-fieldset"><legend>Niveau de conformité visé</legend>' +
      '<label class="demo-check"><input type="radio" name="lvl" value="a"> Niveau A</label>' +
      '<label class="demo-check"><input type="radio" name="lvl" value="aa" checked> Niveau AA</label>' +
      '<label class="demo-check"><input type="radio" name="lvl" value="aaa"> Niveau AAA</label></fieldset>',
    select:
      '<div style="max-width:320px;"><label for="sel-ref" class="demo-label">Référentiel appliqué</label>' +
      '<select id="sel-ref" class="demo-input"><option>RGAA 4.1</option><option selected>WCAG 2.2 AA</option><option>EN 301 549</option></select></div>',
    combobox:
      '<div style="max-width:300px;"><label for="combo1-input" class="demo-label">Choisir un référentiel</label>' +
      '<div style="position:relative;"><input type="text" id="combo1-input" class="demo-input" role="combobox" aria-expanded="false" aria-controls="combo1-list" aria-autocomplete="list" autocomplete="off">' +
      '<ul id="combo1-list" class="combo-list" role="listbox" aria-label="Référentiels" hidden>' +
      '<li role="option" id="combo1-opt-0">RGAA</li><li role="option" id="combo1-opt-1">WCAG 2.2</li>' +
      '<li role="option" id="combo1-opt-2">WCAG-EM</li><li role="option" id="combo1-opt-3">EN 301 549</li>' +
      '<li role="option" id="combo1-opt-4">ADA</li></ul></div>' +
      '<div id="combo1-status" role="status" class="visually-hidden"></div></div>',
    searchfield:
      '<div role="search" style="max-width:340px;"><label for="sf-q" class="demo-label">Rechercher un audit</label>' +
      '<div style="display:flex;gap:8px;"><input type="search" id="sf-q" class="demo-input" aria-describedby="sf-status">' +
      '<button type="button" class="demo-btn" id="sf-go">Chercher</button></div>' +
      '<p id="sf-status" role="status" class="demo-help"></p></div>',
    button:
      '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">' +
      '<button type="button" class="demo-btn">Bouton natif</button>' +
      '<button type="button" class="demo-btn secondary" aria-label="Supprimer l’audit du client A"><span aria-hidden="true">🗑</span></button>' +
      '<span style="font-size:.82rem;color:var(--muted);">← bouton icône : le nom vient d’<code>aria-label</code></span></div>',
    toggle:
      '<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;">' +
      '<button type="button" class="demo-btn secondary toggle-btn" aria-pressed="false">Mode sombre</button>' +
      '<button type="button" class="demo-btn secondary switch-btn" role="switch" aria-checked="false">' +
      '<span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span> Notifications</button></div>',
    slider:
      '<div style="max-width:340px;"><label for="sl-1" class="demo-label">Taux de conformité visé</label>' +
      '<input type="range" id="sl-1" class="demo-range" min="0" max="100" step="5" value="75" aria-describedby="sl-out">' +
      '<output id="sl-out" for="sl-1" class="demo-help">75 %</output></div>',
    dialog:
      '<button type="button" class="demo-btn" id="dialog1-open">Ouvrir le dialogue</button>' +
      '<div id="dialog1" class="dlg-overlay" role="dialog" aria-modal="true" aria-labelledby="dialog1-title" hidden>' +
      '<div class="dlg-box"><h4 id="dialog1-title" style="margin-top:0;font-family:var(--serif);">Confirmer la suppression</h4>' +
      '<p style="color:var(--muted);font-size:.9rem;">Essayez Tab : le focus reste piégé dans cette boîte. Échap ferme.</p>' +
      '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:18px;">' +
      '<button type="button" class="demo-btn secondary" id="dialog1-cancel">Annuler</button>' +
      '<button type="button" class="demo-btn" id="dialog1-confirm">Confirmer</button></div></div></div>',
    drawer:
      '<button type="button" class="demo-btn" id="drawer-open">Ouvrir le tiroir</button>' +
      '<div id="drawer1" class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" hidden>' +
      '<h4 id="drawer-title" style="margin-top:0;font-family:var(--serif);">Filtres d’audit</h4>' +
      '<label class="demo-check"><input type="checkbox"> Erreurs critiques</label>' +
      '<label class="demo-check"><input type="checkbox"> Erreurs sérieuses</label>' +
      '<button type="button" class="demo-btn secondary" id="drawer-close" style="margin-top:14px;">Fermer</button></div>',
    menu:
      '<div style="position:relative;display:inline-block;">' +
      '<button type="button" class="demo-btn" id="menu1-btn" aria-haspopup="true" aria-expanded="false" aria-controls="menu1">Exporter ▾</button>' +
      '<ul id="menu1" class="menu-list" role="menu" aria-labelledby="menu1-btn" hidden>' +
      '<li role="none"><button role="menuitem" type="button" tabindex="-1">Exporter en PDF</button></li>' +
      '<li role="none"><button role="menuitem" type="button" tabindex="-1">Exporter en Word</button></li>' +
      '<li role="none"><button role="menuitem" type="button" tabindex="-1">Exporter en Excel</button></li></ul></div>',
    tooltip:
      '<span style="position:relative;display:inline-block;">' +
      '<button type="button" class="demo-btn secondary" id="tt1-trigger" aria-describedby="tt1-bubble">Supprimer l’audit</button>' +
      '<span role="tooltip" id="tt1-bubble" class="tooltip-bubble" hidden>Cette action est irréversible.</span></span>',
    alert:
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
      '<button type="button" class="demo-btn secondary" id="al-status">Déclencher un statut</button>' +
      '<button type="button" class="demo-btn secondary" id="al-alert">Déclencher une alerte</button></div>' +
      '<div id="al-status-region" role="status" class="notice notice-ok"></div>' +
      '<div id="al-alert-region" role="alert" class="notice notice-err"></div>',
    progress:
      '<div style="max-width:360px;"><p class="demo-label" id="pg-lbl">Progression de l’audit</p>' +
      '<div class="progress" role="progressbar" aria-labelledby="pg-lbl" aria-valuemin="0" aria-valuemax="100" aria-valuenow="60" id="pg-bounded"><span class="progress-fill" style="width:60%;"></span></div>' +
      '<p class="demo-help" id="pg-val">60 % — 3 pages sur 5</p>' +
      '<p class="demo-label" style="margin-top:18px;" id="pg-lbl2">Chargement en cours</p>' +
      '<div class="progress" role="progressbar" aria-labelledby="pg-lbl2" aria-valuetext="Chargement en cours"><span class="progress-indet"></span></div></div>',
    tag:
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">' +
      '<span class="badge-demo badge-crit">◆ Critique</span>' +
      '<span class="badge-demo badge-ser">▲ Sérieux</span>' +
      '<span class="badge-demo badge-ok">● Conforme</span>' +
      '<button type="button" class="demo-btn secondary">Notifications <span class="badge-count" aria-hidden="true">3</span>' +
      '<span class="visually-hidden">, 3 non lues</span></button></div>',
    table:
      '<table class="demo-table" id="tbl-sort"><caption>Violations par page auditée</caption><thead><tr>' +
      '<th scope="col"><button type="button" class="th-sort" data-col="0">Page <span class="sort-ind" aria-hidden="true"></span></button></th>' +
      '<th scope="col"><button type="button" class="th-sort" data-col="1">Critiques <span class="sort-ind" aria-hidden="true"></span></button></th>' +
      '<th scope="col"><button type="button" class="th-sort" data-col="2">Sérieuses <span class="sort-ind" aria-hidden="true"></span></button></th>' +
      '</tr></thead><tbody>' +
      '<tr><th scope="row">Accueil</th><td>3</td><td>7</td></tr>' +
      '<tr><th scope="row">Contact</th><td>1</td><td>2</td></tr>' +
      '<tr><th scope="row">Recherche</th><td>5</td><td>4</td></tr></tbody></table>' +
      '<div id="tbl-status" role="status" class="visually-hidden"></div>',
    tree:
      '<ul role="tree" aria-label="Arborescence des fichiers" id="tree1" class="treeview">' +
      '<li role="treeitem" aria-expanded="true" aria-selected="false" tabindex="0">📁 Vesper Lab' +
      '<ul role="group"><li role="treeitem" aria-selected="false" tabindex="-1">📄 CV.docx</li>' +
      '<li role="treeitem" aria-expanded="false" aria-selected="false" tabindex="-1">📁 Audits' +
      '<ul role="group" hidden><li role="treeitem" aria-selected="false" tabindex="-1">📄 Client A.xlsx</li>' +
      '<li role="treeitem" aria-selected="false" tabindex="-1">📄 Client B.xlsx</li></ul></li></ul></li></ul>',
    carousel:
      '<div class="carousel" id="car1" aria-roledescription="carrousel" aria-label="Projets Vesper Lab">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
      '<button type="button" class="demo-btn secondary" id="car-pause" aria-pressed="false">⏸ Pause</button>' +
      '<button type="button" class="demo-btn secondary" id="car-prev">‹ Précédent</button>' +
      '<button type="button" class="demo-btn secondary" id="car-next">Suivant ›</button></div>' +
      '<div id="car-live" aria-live="polite" aria-atomic="true">' +
      '<div class="car-slide" role="group" aria-roledescription="diapositive" aria-label="1 sur 3">Audit d’un site institutionnel</div>' +
      '<div class="car-slide" role="group" aria-roledescription="diapositive" aria-label="2 sur 3" hidden>Formation équipe produit</div>' +
      '<div class="car-slide" role="group" aria-roledescription="diapositive" aria-label="3 sur 3" hidden>Accessibilité d’un jeu vidéo</div></div></div>',
    video:
      '<video controls width="360" class="demo-video" preload="metadata">' +
      '<source src="assets/demo-video.mp4" type="video/mp4">' +
      '<track kind="captions" srclang="fr" label="Français" default src="assets/demo-captions.vtt">' +
      'Votre navigateur ne prend pas en charge la balise vidéo.</video>' +
      '<p class="demo-help">Activez les sous-titres via le bouton <strong>CC</strong> des contrôles natifs.</p>',
    audio:
      '<button type="button" class="demo-btn" id="audio1-toggle" aria-pressed="false">▶ Jouer le son de test</button>' +
      '<div id="audio1-status" role="status" class="visually-hidden"></div>' +
      '<p class="demo-help">Le son est généré par l’API Web Audio : aucune connexion n’est nécessaire.</p>'
  };

  /* DEMOS ci-dessus = version française, source de référence (testée au lecteur
     d'écran en Phase 1). i18n/<lang>.json peut fournir un objet « demos » qui
     remplace le HTML d'une démo pour la langue active (libellés visibles traduits).
     Le comportement (wireDemos) cible des id stables, identiques dans les deux
     langues, donc rien à changer côté câblage. */
  function mountDemos() {
    var overrides = (state.dict && state.dict.demos) || {};
    all('.demo-box[data-demo]').forEach(function (box) {
      var id = box.getAttribute('data-demo');
      box.innerHTML = overrides[id] || DEMOS[id] || '';
    });
    wireDemos();
  }

  function wireDemos() {
    var byId = function (id) { return document.getElementById(id); };

    /* nettoyage : le carrousel pose un intervalle, à couper avant re-montage */
    if (state._carTimer) { clearInterval(state._carTimer); state._carTimer = null; }

    /* --- accordéon --- */
    (function () {
      var triggers = all('#p-accordion .acc-trigger');
      if (!triggers.length) return;
      triggers.forEach(function (btn, i) {
        btn.addEventListener('click', function () {
          var wasOpen = btn.getAttribute('aria-expanded') === 'true';
          triggers.forEach(function (b) {
            b.setAttribute('aria-expanded', 'false');
            byId(b.getAttribute('aria-controls')).hidden = true;
          });
          if (!wasOpen) {
            btn.setAttribute('aria-expanded', 'true');
            byId(btn.getAttribute('aria-controls')).hidden = false;
          }
        });
        btn.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowDown') { e.preventDefault(); (triggers[i + 1] || triggers[0]).focus(); }
          if (e.key === 'ArrowUp') { e.preventDefault(); (triggers[i - 1] || triggers[triggers.length - 1]).focus(); }
          if (e.key === 'Home') { e.preventDefault(); triggers[0].focus(); }
          if (e.key === 'End') { e.preventDefault(); triggers[triggers.length - 1].focus(); }
        });
      });
    })();

    /* --- disclosure ARIA --- */
    (function () {
      var btn = byId('disc-btn');
      if (!btn) return;
      var panel = byId('disc-panel');
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        panel.hidden = open;
      });
    })();

    /* --- onglets --- */
    (function () {
      var tabs = all('#p-tabs [role="tab"]');
      if (!tabs.length) return;
      var panels = all('#p-tabs [role="tabpanel"]');
      function select(tab) {
        tabs.forEach(function (t) { t.setAttribute('aria-selected', 'false'); t.tabIndex = -1; });
        tab.setAttribute('aria-selected', 'true');
        tab.tabIndex = 0;
        tab.focus();
        panels.forEach(function (p) { p.hidden = (p.id !== tab.getAttribute('aria-controls')); });
      }
      tabs.forEach(function (tab, i) {
        tab.addEventListener('click', function () { select(tab); });
        tab.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowRight') { e.preventDefault(); select(tabs[(i + 1) % tabs.length]); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); select(tabs[(i - 1 + tabs.length) % tabs.length]); }
          if (e.key === 'Home') { e.preventDefault(); select(tabs[0]); }
          if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1]); }
        });
      });
    })();

    /* --- navigation hiérarchique --- */
    all('.navtree-toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        byId(btn.getAttribute('aria-controls')).hidden = open;
      });
    });

    /* --- bouton bascule + interrupteur --- */
    all('.toggle-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('aria-pressed') !== 'true'));
      });
    });
    all('.switch-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.setAttribute('aria-checked', String(btn.getAttribute('aria-checked') !== 'true'));
      });
    });

    /* --- champ texte + validation --- */
    (function () {
      var btn = byId('tf-check');
      if (!btn) return;
      var field = byId('tf-mail');
      var err = byId('tf-err');
      btn.addEventListener('click', function () {
        var v = field.value.trim();
        if (!v) {
          field.setAttribute('aria-invalid', 'true');
          err.textContent = dstr('tfRequired');
        } else if (v.indexOf('@') === -1) {
          field.setAttribute('aria-invalid', 'true');
          err.textContent = dstr('tfInvalid');
        } else {
          field.setAttribute('aria-invalid', 'false');
          err.textContent = '';
        }
      });
    })();

    /* --- case à cocher tri-state --- */
    (function () {
      var parent = byId('cb-all');
      if (!parent) return;
      var children = all('.cb-child');
      function sync() {
        var n = children.filter(function (c) { return c.checked; }).length;
        parent.checked = (n === children.length);
        parent.indeterminate = (n > 0 && n < children.length);
      }
      parent.addEventListener('change', function () {
        children.forEach(function (c) { c.checked = parent.checked; });
        parent.indeterminate = false;
      });
      children.forEach(function (c) { c.addEventListener('change', sync); });
      sync();
    })();

    /* --- combobox --- */
    (function () {
      var input = byId('combo1-input');
      if (!input) return;
      var list = byId('combo1-list');
      var status = byId('combo1-status');
      var options = all('[role="option"]', list);
      var active = -1;
      function visible() { return options.filter(function (o) { return o.style.display !== 'none'; }); }
      function open() { list.hidden = false; input.setAttribute('aria-expanded', 'true'); }
      function close() {
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        active = -1;
        options.forEach(function (o) { o.classList.remove('active'); });
      }
      function setActive(i) {
        var vis = visible();
        options.forEach(function (o) { o.classList.remove('active'); });
        if (!vis.length) return;
        active = (i + vis.length) % vis.length;
        var opt = vis[active];
        opt.classList.add('active');
        input.setAttribute('aria-activedescendant', opt.id);
        try { opt.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }
      function filter() {
        var q = input.value.trim().toLowerCase();
        var n = 0;
        options.forEach(function (o) {
          var m = !q || o.textContent.toLowerCase().indexOf(q) !== -1;
          o.style.display = m ? '' : 'none';
          if (m) n++;
        });
        status.textContent = dplural('comboAvailable', n);
        active = -1;
      }
      input.addEventListener('input', function () { filter(); open(); });
      input.addEventListener('focus', function () { filter(); open(); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) open(); setActive(active + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) open(); setActive(active - 1); }
        else if (e.key === 'Enter') { var vis = visible(); if (!list.hidden && vis[active]) { e.preventDefault(); input.value = vis[active].textContent; close(); } }
        else if (e.key === 'Escape') { close(); }
      });
      options.forEach(function (o) {
        o.addEventListener('click', function () { input.value = o.textContent; close(); input.focus(); });
      });
      document.addEventListener('click', function (e) {
        if (!list.hidden && !list.contains(e.target) && e.target !== input) close();
      });
    })();

    /* --- champ de recherche (démo) --- */
    (function () {
      var btn = byId('sf-go');
      if (!btn) return;
      var q = byId('sf-q');
      var st = byId('sf-status');
      btn.addEventListener('click', function () {
        var n = q.value.trim() ? (q.value.trim().length % 7) : 0;
        st.textContent = dplural('searchFound', n);
      });
    })();

    /* --- curseur --- */
    (function () {
      var sl = byId('sl-1');
      if (!sl) return;
      var out = byId('sl-out');
      sl.addEventListener('input', function () { out.textContent = sl.value + ' %'; });
    })();

    /* --- dialogue + tiroir --- */
    function makeDialog(openId, dialogId, closeIds) {
      var openBtn = byId(openId);
      if (!openBtn) return;
      var dialog = byId(dialogId);
      var last = null;
      function focusables() {
        return all('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', dialog)
          .filter(function (el) { return !el.disabled && el.getAttribute('hidden') === null; });
      }
      function trap(e) {
        if (e.key === 'Escape') { close(); return; }
        if (e.key !== 'Tab') return;
        var f = focusables();
        if (!f.length) return;
        var first = f[0], lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
      }
      function open() {
        last = document.activeElement;
        dialog.hidden = false;
        dialog.style.display = 'flex';
        var f = focusables();
        if (f[0]) f[0].focus();
        document.addEventListener('keydown', trap);
      }
      function close() {
        dialog.hidden = true;
        dialog.style.display = 'none';
        document.removeEventListener('keydown', trap);
        if (last) last.focus();
      }
      openBtn.addEventListener('click', open);
      closeIds.forEach(function (id) { var b = byId(id); if (b) b.addEventListener('click', close); });
    }
    makeDialog('dialog1-open', 'dialog1', ['dialog1-cancel', 'dialog1-confirm']);
    makeDialog('drawer-open', 'drawer1', ['drawer-close']);

    /* --- menu d'actions --- */
    (function () {
      var btn = byId('menu1-btn');
      if (!btn) return;
      var menu = byId('menu1');
      var items = all('[role="menuitem"]', menu);
      function open(i) { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); items[i].focus(); }
      function close(back) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); }
      btn.addEventListener('click', function () { if (menu.hidden) { open(0); } else { close(false); } });
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); open(0); }
        if (e.key === 'Escape') { close(false); }
      });
      items.forEach(function (item, i) {
        item.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
          if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
          if (e.key === 'Escape') { e.preventDefault(); close(true); }
          if (e.key === 'Tab') { close(false); }
          if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
          if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
        });
        item.addEventListener('click', function () { close(true); });
      });
      document.addEventListener('click', function (e) {
        if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) close(false);
      });
    })();

    /* --- infobulle --- */
    (function () {
      var trigger = byId('tt1-trigger');
      if (!trigger) return;
      var bubble = byId('tt1-bubble');
      function show() { bubble.hidden = false; }
      function hide() { bubble.hidden = true; }
      trigger.addEventListener('mouseenter', show);
      trigger.addEventListener('focus', show);
      trigger.addEventListener('mouseleave', hide);
      trigger.addEventListener('blur', hide);
      trigger.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
      bubble.addEventListener('mouseenter', show);
      bubble.addEventListener('mouseleave', hide);
    })();

    /* --- alertes --- */
    (function () {
      var s = byId('al-status');
      if (!s) return;
      var a = byId('al-alert');
      var sr = byId('al-status-region');
      var ar = byId('al-alert-region');
      s.addEventListener('click', function () {
        sr.textContent = dstr('alertSaved', { time: new Date().toLocaleTimeString(dstr('timeLocale')) });
      });
      a.addEventListener('click', function () { ar.textContent = dstr('alertFailed'); });
    })();

    /* --- tableau triable --- */
    (function () {
      var table = byId('tbl-sort');
      if (!table) return;
      var status = byId('tbl-status');
      var tbody = table.querySelector('tbody');
      var headers = all('.th-sort', table);
      headers.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var th = btn.closest('th');
          var col = parseInt(btn.dataset.col, 10);
          var asc = th.getAttribute('aria-sort') !== 'ascending';
          all('th', table).forEach(function (h) { h.removeAttribute('aria-sort'); });
          headers.forEach(function (h) { h.querySelector('.sort-ind').textContent = ''; });
          th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
          btn.querySelector('.sort-ind').textContent = asc ? ' ▲' : ' ▼';
          var rows = all('tr', tbody);
          rows.sort(function (r1, r2) {
            var a = r1.children[col].textContent.trim();
            var b = r2.children[col].textContent.trim();
            var na = parseFloat(a), nb = parseFloat(b);
            var cmp = (!isNaN(na) && !isNaN(nb)) ? (na - nb) : a.localeCompare(b, 'fr');
            return asc ? cmp : -cmp;
          });
          rows.forEach(function (r) { tbody.appendChild(r); });
          status.textContent = dstr(asc ? 'sortedAsc' : 'sortedDesc', { col: btn.textContent.trim() });
        });
      });
    })();

    /* --- arborescence --- */
    (function () {
      var tree = byId('tree1');
      if (!tree) return;
      function items() { return all('[role="treeitem"]', tree); }
      function visibleItems() {
        return items().filter(function (it) {
          var g = it.parentElement.closest('[role="group"]');
          while (g) { if (g.hidden) return false; g = g.parentElement ? g.parentElement.closest('[role="group"]') : null; }
          return true;
        });
      }
      function focusItem(it) { items().forEach(function (i) { i.tabIndex = -1; }); it.tabIndex = 0; it.focus(); }
      function groupOf(it) { return Array.prototype.filter.call(it.children, function (c) { return c.getAttribute && c.getAttribute('role') === 'group'; })[0]; }
      function parentOf(it) { var g = it.parentElement.closest('[role="group"]'); return g ? g.closest('[role="treeitem"]') : null; }
      function select(it) {
        items().forEach(function (i) { i.setAttribute('aria-selected', 'false'); i.classList.remove('selected'); });
        it.setAttribute('aria-selected', 'true');
        it.classList.add('selected');
      }
      items().forEach(function (it) {
        it.addEventListener('click', function (e) { e.stopPropagation(); select(it); focusItem(it); });
        it.addEventListener('keydown', function (e) {
          var vis = visibleItems();
          var idx = vis.indexOf(it);
          var g = groupOf(it);
          var expanded = g && !g.hidden;
          if (e.key === 'ArrowDown') { e.preventDefault(); if (vis[idx + 1]) focusItem(vis[idx + 1]); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); if (vis[idx - 1]) focusItem(vis[idx - 1]); }
          else if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (g && !expanded) { g.hidden = false; it.setAttribute('aria-expanded', 'true'); }
            else if (g && expanded) { var f = g.querySelector('[role="treeitem"]'); if (f) focusItem(f); }
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (g && expanded) { g.hidden = true; it.setAttribute('aria-expanded', 'false'); }
            else { var p = parentOf(it); if (p) focusItem(p); }
          } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(it); }
          else if (e.key === 'Home') { e.preventDefault(); focusItem(vis[0]); }
          else if (e.key === 'End') { e.preventDefault(); focusItem(vis[vis.length - 1]); }
        });
      });
    })();

    /* --- carrousel --- */
    (function () {
      var car = byId('car1');
      if (!car) return;
      var slides = all('.car-slide', car);
      var live = byId('car-live');
      var pause = byId('car-pause');
      var idx = 0;

      function show(i, announce) {
        idx = (i + slides.length) % slides.length;
        slides.forEach(function (s, k) { s.hidden = (k !== idx); });
        live.setAttribute('aria-live', announce ? 'polite' : 'off');
      }
      function start() {
        state._carTimer = setInterval(function () { show(idx + 1, false); }, 4000);
        pause.setAttribute('aria-pressed', 'false');
        pause.textContent = dstr('carPause');
        live.setAttribute('aria-live', 'off');
      }
      function stop() {
        clearInterval(state._carTimer);
        state._carTimer = null;
        pause.setAttribute('aria-pressed', 'true');
        pause.textContent = dstr('carResume');
        live.setAttribute('aria-live', 'polite');
      }
      pause.addEventListener('click', function () { if (state._carTimer) { stop(); } else { start(); } });
      byId('car-prev').addEventListener('click', function () { if (state._carTimer) stop(); show(idx - 1, true); });
      byId('car-next').addEventListener('click', function () { if (state._carTimer) stop(); show(idx + 1, true); });

      var reduced = false;
      try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
      show(0, false);
      if (!reduced) { start(); } else { stop(); }
    })();

    /* --- audio de test --- */
    (function () {
      var btn = byId('audio1-toggle');
      if (!btn) return;
      var status = byId('audio1-status');
      var ctx = null, osc = null, gain = null, playing = false;
      btn.addEventListener('click', function () {
        if (!playing) {
          try {
            ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
            osc = ctx.createOscillator();
            gain = ctx.createGain();
            gain.gain.value = 0.08;
            osc.type = 'sine';
            osc.frequency.value = 440;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            playing = true;
            btn.setAttribute('aria-pressed', 'true');
            btn.textContent = dstr('audioPause');
            status.textContent = dstr('audioPlaying');
          } catch (e) { status.textContent = dstr('audioUnavailable'); }
        } else {
          if (osc) { try { osc.stop(); } catch (e) {} osc.disconnect(); osc = null; }
          playing = false;
          btn.setAttribute('aria-pressed', 'false');
          btn.textContent = dstr('audioPlay');
          status.textContent = dstr('audioStopped');
        }
      });
    })();
  }

  /* ============================================================
     Persistance des coches WCAG
     ============================================================ */
  function readChecks() {
    try { return JSON.parse(lsGet('checks') || '{}'); } catch (e) { return {}; }
  }
  function writeChecks(obj) { lsSet('checks', JSON.stringify(obj)); }

  function restoreChecks() {
    var data = readChecks();
    all('.wcag-list input[type="checkbox"]').forEach(function (cb) {
      var m = /^wc-(.+)-(\d+)$/.exec(cb.id);
      if (!m) return;
      var cid = m[1], idx = m[2];
      var on = !!(data[cid] && data[cid][idx]);
      cb.checked = on;
      cb.closest('li').classList.toggle('checked', on);
    });
  }

  function wireChecks() {
    all('.wcag-list input[type="checkbox"]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var m = /^wc-(.+)-(\d+)$/.exec(cb.id);
        if (!m) return;
        var cid = m[1], idx = m[2];
        var data = readChecks();
        if (!data[cid]) data[cid] = {};
        if (cb.checked) data[cid][idx] = true; else delete data[cid][idx];
        if (Object.keys(data[cid]).length === 0) delete data[cid];
        writeChecks(data);
        cb.closest('li').classList.toggle('checked', cb.checked);
        if (typeof updateReportCount === 'function') updateReportCount();
      });
    });
  }

  /* ============================================================
     Recherche filtrante
     ============================================================ */
  function applyFilter() {
    var input = $('#search');
    var q = (input ? input.value : '').trim().toLowerCase();
    var n = 0;
    all('section.pattern').forEach(function (sec) {
      var hay = (sec.getAttribute('data-terms') || '') + ' ' +
                sec.querySelector('h3').textContent.toLowerCase() + ' ' +
                (sec.getAttribute('data-cat') || '');
      var catOk = !state.catFilter || sec.getAttribute('data-cat') === state.catFilter;
      var textOk = !q || hay.toLowerCase().indexOf(q) !== -1;
      var match = catOk && textOk;
      sec.hidden = !match;
      if (match) n++;
    });
    all('.cat-block').forEach(function (b) {
      b.hidden = !all('section.pattern', b).some(function (s) { return !s.hidden; });
    });
    var no = $('#noResults');
    if (no) no.hidden = n !== 0;
    var st = $('#search-status');
    if (st && state.dict) {
      st.textContent = q
        ? state.dict.ui.resultCountFor.replace('{n}', n).replace('{q}', input.value.trim())
        : '';
    }
    return n;
  }

  function wireSearch() {
    var input = $('#search');
    if (!input) return;
    input.addEventListener('input', applyFilter);
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (applyFilter() > 0) {
        var first = all('section.pattern').filter(function (s) { return !s.hidden; })[0];
        var h = first.querySelector('h3');
        h.setAttribute('tabindex', '-1');
        h.focus();
        try { first.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e2) {}
      }
    });
  }

  /* ============================================================
     Filtres par catégorie
     ============================================================ */
  function renderFilters() {
    var wrap = $('.filters');
    if (!wrap || !state.dict) return;
    all('button.chip', wrap).forEach(function (b) { b.remove(); });

    var cats = [];
    state.dict.components.forEach(function (c) {
      if (cats.indexOf(c.category) === -1) cats.push(c.category);
    });

    function chip(cat, label, pressed) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.setAttribute('data-cat', cat);
      b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      b.textContent = label;
      b.addEventListener('click', function () {
        state.catFilter = cat;
        all('button.chip', wrap).forEach(function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        applyFilter();
      });
      wrap.appendChild(b);
    }

    chip('', state.dict.ui.filterAll, !state.catFilter);
    cats.forEach(function (cat) {
      chip(cat, state.dict.categories[cat] || cat, state.catFilter === cat);
    });
  }

  /* Le thème (un seul bouton sombre / clair) est géré par l'en-tête partagé : assets/vesper-nav/. */

  /* ============================================================
     Mode export + onglet Export (même modèle que Vesper Compass)
     - le mode export affiche, sur chaque fiche, la case « inclure », la zone et la note ;
     - l'onglet Export récapitule la sélection et propose format, contenu, langue, titre ;
     - un seul corps de document sert au PDF et à la page HTML.
     ============================================================ */
  var DEFAULT_OPTS = { format: 'pdf', inc: ['zone', 'note', 'nonconf'], exlang: null, title: '' };
  state.exportMode = false;
  state.dicts = {};
  state.opts = null;

  function announceReport(msg) {
    var live = $('#report-mode-live');
    if (live) live.textContent = msg || '';
  }

  var toastEl, toastTimer;
  function notify(msg) {
    toastEl = toastEl || $('#toast');
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 5000);
  }

  function readInclude() { try { return JSON.parse(lsGet('report-include') || '{}'); } catch (e) { return {}; } }
  function writeInclude(o) { lsSet('report-include', JSON.stringify(o)); }
  function readFields() { try { return JSON.parse(lsGet('report-fields') || '{}'); } catch (e) { return {}; } }
  function writeFields(o) { lsSet('report-fields', JSON.stringify(o)); }
  function loadOpts() {
    var o = {};
    try { o = JSON.parse(lsGet('export-opts') || '{}'); } catch (e) {}
    state.opts = Object.assign({}, DEFAULT_OPTS, o);
    if (!Array.isArray(state.opts.inc)) state.opts.inc = DEFAULT_OPTS.inc.slice();
  }
  function persistOpts() { lsSet('export-opts', JSON.stringify(state.opts)); }

  /* Textes de l'interface : {n}, {fmt}, {name}… remplacés. */
  function ui(key, vars, lang) {
    var d = (lang && state.dicts[lang]) || state.dict;
    var s = (d && d.ui[key]) || key;
    Object.keys(vars || {}).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }
  function uiN(base, n, vars, lang) {
    var v = Object.assign({ n: n }, vars || {});
    return ui(base + (n === 1 ? 'One' : 'Many'), v, lang);
  }

  function selectedIds() {
    var inc = readInclude();
    return Object.keys(inc).filter(function (id) { return inc[id]; });
  }
  function exportLang() { return state.opts.exlang || state.lang; }
  function has(opt) { return state.opts.inc.indexOf(opt) > -1; }
  function stamp() { return new Date().toISOString().slice(0, 10); }
  function fmtLabel(f) {
    return { pdf: ui('fmtPdf'), html: ui('fmtHtml'), csv: 'CSV', json: 'JSON', auditor: ui('fmtAuditorGo') }[f];
  }

  /* Les libellés WCAG contiennent du <code>…</code> et des entités : texte brut. */
  function plainText(s) {
    return String(s)
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  /* ---------- mode export (bouton + bandeau) ---------- */
  function setExportMode(on, silent) {
    state.exportMode = on;
    document.body.classList.toggle('report-mode', on);
    renderBanner();
    if (!silent) announceReport(ui(on ? 'reportModeOn' : 'reportModeOff'));
  }

  function renderBanner() {
    var btn = $('#report-mode-toggle'), b = $('#exportBanner');
    if (!btn || !b || !state.dict) return;
    btn.setAttribute('aria-pressed', state.exportMode ? 'true' : 'false');
    btn.textContent = ui(state.exportMode ? 'reportModeToggleOn' : 'reportModeToggle');
    if (!state.exportMode) { b.hidden = true; b.textContent = ''; return; }
    var n = selectedIds().length;
    b.innerHTML = escapeHtml(ui('exportBannerLead') + ' ' + uiN('sel', n)) +
      (n > 0 ? ' <a href="#panel-export" id="bannerLink">' + escapeHtml(ui('exportBannerLink', { n: n })) + '</a>' : '');
    b.hidden = false;
    var link = $('#bannerLink');
    if (link) link.addEventListener('click', function (e) { e.preventDefault(); setTab('export', true); });
  }

  /* ---------- onglets (motif ARIA complet) ---------- */
  var TABS = ['table', 'export'];
  function setTab(name, focusPanel) {
    TABS.forEach(function (k) {
      var on = k === name;
      $('#panel-' + k).hidden = !on;
      var tab = $('#tab-' + k);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    if (focusPanel) { var h = name === 'export' ? $('#exportHeading') : $('#search'); if (h) h.focus(); }
  }

  function initTabs() {
    var tabs = all('.tabs [role="tab"]');
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { setTab(tab.getAttribute('data-tab'), false); });
      tab.addEventListener('keydown', function (e) {
        var k = e.key, j = -1;
        if (k === 'ArrowRight') j = (i + 1) % tabs.length;
        else if (k === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
        else if (k === 'Home') j = 0;
        else if (k === 'End') j = tabs.length - 1;
        if (j < 0) return;
        e.preventDefault();
        setTab(tabs[j].getAttribute('data-tab'), false);
        tabs[j].focus();
      });
    });
    var back = $('#backToGlossary');
    if (back) back.addEventListener('click', function (e) {
      e.preventDefault();
      setExportMode(true, true);
      setTab('table', true);
    });
  }

  /* ---------- sélection ---------- */
  function setIncluded(id, on) {
    var inc = readInclude();
    if (on) inc[id] = true; else delete inc[id];
    writeInclude(inc);
    var cb = $('#ri-' + id);
    if (cb) {
      cb.checked = on;
      var box = cb.closest('.report-ctl').querySelector('.report-fields');
      if (box) box.hidden = !on;
    }
    updateReportCount();
  }

  function restoreReportCtl() {
    var inc = readInclude();
    var fields = readFields();
    all('.report-ctl').forEach(function (fs) {
      var cb = fs.querySelector('input[type="checkbox"]');
      if (!cb) return;
      var id = cb.id.replace(/^ri-/, '');
      var on = !!inc[id];
      cb.checked = on;
      var box = fs.querySelector('.report-fields');
      if (box) box.hidden = !on;
      var f = fields[id] || {};
      var z = fs.querySelector('#rz-' + id), n = fs.querySelector('#rn-' + id);
      if (z) z.value = f.zone || '';
      if (n) n.value = f.note || '';
    });
    updateReportCount();
  }

  function wireReportCtl() {
    all('.report-ctl').forEach(function (fs) {
      var cb = fs.querySelector('input[type="checkbox"]');
      if (!cb) return;
      var id = cb.id.replace(/^ri-/, '');
      var z = fs.querySelector('#rz-' + id), n = fs.querySelector('#rn-' + id);
      cb.addEventListener('change', function () { setIncluded(id, cb.checked); });
      function saveFields() {
        var f = readFields();
        var cur = f[id] || {};
        cur.zone = z ? z.value : '';
        cur.note = n ? n.value : '';
        if (!cur.zone && !cur.note) delete f[id]; else f[id] = cur;
        writeFields(f);
      }
      if (z) z.addEventListener('input', saveFields);
      if (n) n.addEventListener('input', saveFields);
    });
  }

  /* Appelée à chaque changement de sélection ou de case WCAG. */
  function updateReportCount() {
    if (!state.dict) return;
    renderBanner();
    renderExportPanel();
    renderTabCount();
  }

  function renderTabCount() {
    var n = selectedIds().length;
    var l = $('#tabExportLabel');
    // Un seul texte « Export (3) » : les lecteurs d'écran lisent l'espace avant la parenthèse.
    if (l) l.textContent = ui('tabExport') + (n > 0 ? ' (' + n + ')' : '');
  }

  /* ---------- onglet Export : récapitulatif + formulaire ---------- */
  function renderExportPanel() {
    var root = $('#reportPanel');
    if (!root || !state.dict) return;
    var ids = selectedIds();
    var n = ids.length;
    var checks = readChecks();
    root.innerHTML = '';
    $('#exportHeading').textContent = uiN('exportHead', n);
    $('#noSelection').hidden = n > 0;

    var order = [], byCat = {};
    state.dict.components.forEach(function (c) {
      if (ids.indexOf(c.id) < 0) return;
      if (!byCat[c.category]) { byCat[c.category] = []; order.push(c.category); }
      byCat[c.category].push(c);
    });
    order.forEach(function (cat) {
      var section = document.createElement('section');
      var h3 = document.createElement('h3');
      h3.textContent = state.dict.categories[cat] || cat;
      section.appendChild(h3);
      var box = document.createElement('div');
      box.className = 'guideline-group';
      var ul = document.createElement('ul');
      byCat[cat].forEach(function (c) {
        var li = document.createElement('li');
        var count = checks[c.id] ? Object.keys(checks[c.id]).length : 0;
        li.innerHTML = '<span class="nm">' + escapeHtml(c.name) + '</span>' +
          (count ? '<span class="pill">' + escapeHtml(uiN('issues', count)) + '</span>' : '');
        var rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'remove-btn';
        rm.setAttribute('data-id', c.id);
        rm.setAttribute('aria-label', ui('removeAria', { name: c.name }));
        rm.innerHTML = '<span aria-hidden="true">×</span>';
        rm.addEventListener('click', function () { removeFromExport(c.id, c.name); });
        li.appendChild(rm);
        ul.appendChild(li);
      });
      box.appendChild(ul);
      section.appendChild(box);
      root.appendChild(section);
    });

    var go = $('#exportGoBtn');
    go.textContent = uiN('exportGo', n, { fmt: fmtLabel(state.opts.format) });
    go.disabled = n === 0;
    syncExportForm();
  }

  // Après un retrait, le focus va sur l'élément suivant (ou sur le titre s'il n'en reste plus).
  function removeFromExport(id, name) {
    var btns = all('#reportPanel .remove-btn');
    var idx = btns.map(function (b) { return b.getAttribute('data-id'); }).indexOf(id);
    var nextId = btns[idx + 1] ? btns[idx + 1].getAttribute('data-id') : (btns[idx - 1] ? btns[idx - 1].getAttribute('data-id') : null);
    setIncluded(id, false);
    announceReport(ui('removedFromExport', { name: name }));
    var target = nextId && $('#reportPanel .remove-btn[data-id="' + nextId + '"]');
    (target || $('#exportHeading')).focus();
  }

  function syncExportForm() {
    var o = state.opts, f = $('#exportForm');
    all('input[name="format"]', f).forEach(function (r) { r.checked = r.value === o.format; });
    all('input[name="inc"]', f).forEach(function (c) { c.checked = o.inc.indexOf(c.value) > -1; });
    all('input[name="exlang"]', f).forEach(function (r) { r.checked = r.value === (o.exlang || state.lang); });
    var t = $('#exportTitle');
    if (t && document.activeElement !== t) t.value = o.title || '';
    $('#pdfHelp').hidden = o.format !== 'pdf';
    // Export Auditor : le contenu est fixe, seule la langue compte.
    $('#contentFieldset').hidden = o.format === 'auditor';
  }

  function readExportForm() {
    var o = state.opts, f = $('#exportForm');
    var fm = $('input[name="format"]:checked', f); if (fm) o.format = fm.value;
    o.inc = all('input[name="inc"]', f).filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
    var lg = $('input[name="exlang"]:checked', f); if (lg) o.exlang = lg.value;
    o.title = $('#exportTitle').value;
    persistOpts();
  }

  /* ---------- données de l'export ---------- */
  function docTitle(lang) { return (state.opts.title || '').trim() || ui('docDefaultTitle', null, lang); }

  /* Une entrée par composant sélectionné, dans l'ordre du dictionnaire de la langue d'export. */
  function buildEntries(dict) {
    var inc = readInclude(), fields = readFields(), checks = readChecks();
    var out = [];
    dict.components.forEach(function (c) {
      if (!inc[c.id]) return;
      var picked = checks[c.id] || {};
      var nc = [];
      Object.keys(picked).forEach(function (idx) {
        var ck = c.checks[+idx];
        if (ck && picked[idx]) nc.push({ sc: ck.sc, text: ck.text });
      });
      var f = fields[c.id] || {};
      out.push({
        id: c.id,
        category: dict.categories[c.category] || c.category,
        name: c.name,
        description: c.description,
        zone: f.zone || '',
        note: f.note || '',
        nonConformities: nc
      });
    });
    return out;
  }

  function withDict(lang) {
    if (state.dicts[lang]) return Promise.resolve(state.dicts[lang]);
    return loadDict(lang).then(function (d) { state.dicts[lang] = d; return d; });
  }

  /* ---------- corps du document (PDF et page HTML) ---------- */
  var LIBRARY_URL = 'https://library.vesperlab.dev/';
  var SITE_URL = { fr: 'https://vesperlab.dev/', en: 'https://vesperlab.dev/en/' };
  function linked(tpl, label, url) {
    var parts = tpl.split('{link}');
    return escapeHtml(parts[0]) + '<a href="' + escapeHtml(url) + '">' + escapeHtml(label) + '</a>' + escapeHtml(parts.slice(1).join(''));
  }
  function dateLabel(lang) { return new Date().toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA'); }

  // h1 > h2 catégorie > h3 composant > liste de définitions. Une seule structure sémantique.
  function docBodyHtml(lang, dict) {
    var entries = buildEntries(dict);
    var h = '<h1>' + escapeHtml(docTitle(lang)) + '</h1>';
    h += '<p class="doc-meta">' + linked(ui('docGenerated', { date: dateLabel(lang), link: '{link}' }, lang), 'Vesper Library', LIBRARY_URL) +
      ' · ' + escapeHtml(uiN('docCount', entries.length, null, lang)) + '</p>';
    var lastCat = null;
    entries.forEach(function (e) {
      if (e.category !== lastCat) { h += '<h2>' + escapeHtml(e.category) + '</h2>'; lastCat = e.category; }
      h += '<section class="crit"><h3>' + escapeHtml(e.name) + '</h3><dl>';
      if (has('zone') && e.zone) h += '<dt>' + escapeHtml(ui('printZone', null, lang)) + '</dt><dd>' + escapeHtml(e.zone) + '</dd>';
      if (has('note') && e.note) h += '<dt>' + escapeHtml(ui('printNote', null, lang)) + '</dt><dd>' + escapeHtml(e.note) + '</dd>';
      if (has('description') && e.description) h += '<dt>' + escapeHtml(ui('colDescription', null, lang)) + '</dt><dd>' + e.description + '</dd>';
      if (has('nonconf') && e.nonConformities.length) {
        h += '<dt>' + escapeHtml(ui('printNonConf', null, lang)) + '</dt><dd><ul>';
        e.nonConformities.forEach(function (nc) { h += '<li><strong>' + escapeHtml(nc.sc) + '</strong> : ' + nc.text + '</li>'; });
        h += '</ul></dd>';
      }
      h += '</dl></section>';
    });
    h += '<p class="doc-source">' + linked(ui('docSource', { link: '{link}' }, lang), LIBRARY_URL.replace('https://', ''), LIBRARY_URL) + '</p>';
    h += '<p class="doc-source">' + linked(ui('docToolOf', { link: '{link}' }, lang), 'VesperLab', SITE_URL[lang]) + '</p>';
    return h;
  }

  /* ---------- téléchargement ---------- */
  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function fileBase(lang) { return 'VesperLab-Library-' + stamp() + '-' + lang.toUpperCase(); }

  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }

  function exportCsv(lang, dict) {
    var entries = buildEntries(dict);
    var cols = [ui('colCategory', null, lang), ui('colComponent', null, lang)];
    if (has('zone')) cols.push(ui('colZone', null, lang));
    if (has('note')) cols.push(ui('colNote', null, lang));
    if (has('description')) cols.push(ui('colDescription', null, lang));
    if (has('nonconf')) cols.push(ui('colCriterion', null, lang), ui('pointNotMet', null, lang));
    var lines = [cols.map(csvCell).join(';')];
    entries.forEach(function (e) {
      var base = [e.category, e.name];
      if (has('zone')) base.push(e.zone);
      if (has('note')) base.push(e.note);
      if (has('description')) base.push(plainText(e.description));
      if (has('nonconf') && e.nonConformities.length) {
        e.nonConformities.forEach(function (nc) { lines.push(base.concat([nc.sc, plainText(nc.text)]).map(csvCell).join(';')); });
      } else {
        lines.push((has('nonconf') ? base.concat(['', '']) : base).map(csvCell).join(';'));
      }
    });
    download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), fileBase(lang) + '.csv');
    return entries.length;
  }

  function exportJson(lang, dict) {
    var entries = buildEntries(dict).map(function (e) {
      var o = { id: e.id, category: e.category, name: e.name };
      if (has('description')) o.description = plainText(e.description);
      if (has('zone')) o.zone = e.zone;
      if (has('note')) o.note = e.note;
      if (has('nonconf')) o.nonConformities = e.nonConformities.map(function (nc) { return { sc: nc.sc, text: plainText(nc.text) }; });
      return o;
    });
    var out = { generator: 'Vesper Library', schema: 1, date: stamp(), lang: lang, title: docTitle(lang), entries: entries };
    download(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json;charset=utf-8' }), fileBase(lang) + '.json');
    return entries.length;
  }

  /* Export Auditor : une ligne par (composant sélectionné × case WCAG cochée), à vérifier
     et compléter dans Auditor (gravité et impact laissés vides). Format lu par
     importSonar() côté Auditor, branche format === 'vesper-library-findings'.
     Le fichier est téléchargé ; la copie presse-papiers est un plus. */
  function exportAuditor(lang, dict) {
    var fields = readFields(), checks = readChecks(), inc = readInclude();
    var findings = [];
    dict.components.forEach(function (c) {
      if (!inc[c.id]) return;
      var f = fields[c.id] || {}, picked = checks[c.id] || {};
      var zone = c.name + (f.zone ? ' : ' + f.zone : '');
      Object.keys(picked).forEach(function (idx) {
        var ck = c.checks[+idx];
        if (!ck || !picked[idx]) return;
        findings.push({ zone: zone, sc: ck.sc, problem: plainText(ck.text), fix: f.note || '', severity: '', impact: '' });
      });
    });
    var payload = { generator: 'Vesper Library', format: 'vesper-library-findings', lang: lang,
      client: '', url: '', date: stamp(), findings: findings };
    var json = JSON.stringify(payload, null, 2);
    download(new Blob([json], { type: 'application/json' }), 'VesperLab-Library-constats-' + stamp() + '-' + lang + '.json');
    copyText(json).catch(function () {});
    return findings.length;
  }

  function copyLegacy(text) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.focus(); ta.select();
        var ok = document.execCommand('copy');
        ta.remove();
        if (ok) resolve(); else reject(new Error('execCommand'));
      } catch (e) { reject(e); }
    });
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return copyLegacy(text); });
    }
    return copyLegacy(text);
  }

  // Page HTML autonome : titres, lang, styles dans la page, aucune ressource externe.
  function exportHtml(lang, dict) {
    var css = 'body{font-family:system-ui,Arial,sans-serif;line-height:1.6;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1c1b19;background:#fff}' +
      'h1{font-family:Georgia,serif;font-size:1.9rem;margin:0 0 .25rem}h2{font-family:Georgia,serif;font-size:1.4rem;margin:2.2rem 0 .5rem;border-bottom:1px solid #b9af9f;padding-bottom:.25rem}' +
      'h3{font-size:1.1rem;margin:1rem 0 .2rem}.doc-meta,.doc-source{color:#555;font-size:.9rem;margin:.1rem 0}dt{font-weight:700;margin-top:.5rem}dd{margin:0}dd ul{margin:.2rem 0;padding-left:1.2rem}' +
      'section.crit{border-top:1px solid #ddd;padding-bottom:.4rem}a{color:#2f5d12}code{font-family:ui-monospace,monospace}@media print{body{margin:0}}';
    var html = '<!DOCTYPE html>\n<html lang="' + lang + '">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + escapeHtml(docTitle(lang)) + '</title>\n<style>' + css + '</style>\n</head>\n<body>\n<main>\n' + docBodyHtml(lang, dict) + '\n</main>\n</body>\n</html>\n';
    download(new Blob([html], { type: 'text/html;charset=utf-8' }), fileBase(lang) + '.html');
    return selectedIds().length;
  }

  // PDF : on imprime #print-root. Le temps de l'impression, <title> et <html lang> prennent ceux
  // de l'export pour que le PDF enregistré porte le bon titre et la bonne langue.
  function exportPdf(lang, dict) {
    var prevTitle = document.title, prevLang = document.documentElement.lang;
    var root = $('#print-root');
    root.removeAttribute('aria-hidden');
    root.setAttribute('lang', lang);
    root.innerHTML = docBodyHtml(lang, dict);
    document.title = docTitle(lang);
    document.documentElement.lang = lang;
    var restored = false;
    function restore() {
      if (restored) return; restored = true;
      document.title = prevTitle; document.documentElement.lang = prevLang;
      root.innerHTML = '';
      root.setAttribute('aria-hidden', 'true');
      ['pointerdown', 'keydown'].forEach(function (e) { document.removeEventListener(e, restore, true); });
    }
    // Chrome peut relire le titre après afterprint : on garde titre et langue jusqu'au prochain geste, 60 s au plus.
    window.addEventListener('afterprint', function () {
      ['pointerdown', 'keydown'].forEach(function (e) { document.addEventListener(e, restore, true); });
    }, { once: true });
    window.print();
    setTimeout(restore, 60000);
    return selectedIds().length;
  }

  function runExport() {
    if (!selectedIds().length) return;
    readExportForm();
    var f = state.opts.format, lang = exportLang();
    withDict(lang).then(function (dict) {
      var n;
      if (f === 'csv') n = exportCsv(lang, dict);
      else if (f === 'json') n = exportJson(lang, dict);
      else if (f === 'html') n = exportHtml(lang, dict);
      else if (f === 'auditor') n = exportAuditor(lang, dict);
      else n = exportPdf(lang, dict);
      if (f === 'pdf') notify(ui('toastPdfHelp'));
      else if (f === 'auditor') notify(ui('toastAuditor', { n: n }));
      else notify(ui('toastExported', { fmt: fmtLabel(f), n: n }));
    }).catch(function () { notify('Export impossible.'); });
  }

  /* ---------- remise à zéro (dialogue natif) ---------- */
  function resetAll() {
    lsDel('checks'); lsDel('report-include'); lsDel('report-fields'); lsDel('report-meta'); lsDel('export-opts');
    all('.wcag-list input[type="checkbox"]').forEach(function (cb) {
      cb.checked = false;
      var li = cb.closest('li');
      if (li) li.classList.remove('checked');
    });
    loadOpts();
    restoreReportCtl();
    notify(ui('toastReset'));
  }

  function initReportMode() {
    var btn = $('#report-mode-toggle');
    if (!btn) return;
    loadOpts();
    initTabs();
    btn.addEventListener('click', function () { setExportMode(!state.exportMode); });

    var form = $('#exportForm');
    form.addEventListener('submit', function (e) { e.preventDefault(); runExport(); });
    // Le format change le libellé du bouton ; le reste des options est relu à l'export.
    form.addEventListener('change', function () { readExportForm(); renderExportPanel(); });
    $('#exportTitle').addEventListener('input', function () { state.opts.title = this.value; persistOpts(); });

    var dlg = $('#resetDialog');
    $('#resetAllBtn').addEventListener('click', function () { if (dlg.showModal) dlg.showModal(); else if (window.confirm(ui('resetDialogTitle'))) resetAll(); });
    $('#resetCancel').addEventListener('click', function () { dlg.close(); $('#resetAllBtn').focus(); });
    $('#resetConfirm').addEventListener('click', function () { dlg.close(); resetAll(); $('#exportHeading').focus(); });
  }

  /* Les tâches suivantes ajoutent leurs sections ICI, avant la parenthèse fermante. */
})();

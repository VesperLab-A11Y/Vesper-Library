/* vesper-nav.js : comportements de l'en-tête partagé Vesper Lab.
   GÉNÉRÉ par vesper-nav (source : ~/Desktop/vesper-nav/src/nav.js). Ne pas modifier dans les outils.
   Amélioration progressive : sans JS, l'en-tête reste complet et cliquable. */
(function () {
  'use strict';
  var DATA = {"labels":{"lab":{"fr":"Lab","en":"Lab"},"tools":{"fr":"Tools","en":"Tools"},"toolkit":{"fr":"Toolkit","en":"Toolkit"},"compass":{"fr":"Compass","en":"Compass"},"viewer":{"fr":"Viewer","en":"Viewer"},"transcript":{"fr":"Transcript","en":"Transcript"},"school":{"fr":"School","en":"School"},"visible":{"fr":"Visible","en":"Visible"},"library":{"fr":"Library","en":"Library"},"blog":{"fr":"Blog","en":"Blog"}},"hrefs":{"lab":{"fr":"https://vesperlab.dev/le-lab/","en":"https://vesperlab.dev/en/the-lab/"},"toolkit":{"fr":"https://toolkit.vesperlab.dev/","en":"https://toolkit.vesperlab.dev/"},"compass":{"fr":"https://compass.vesperlab.dev/","en":"https://compass.vesperlab.dev/"},"viewer":{"fr":"https://toolkit.vesperlab.dev/scan-results.html","en":"https://toolkit.vesperlab.dev/scan-results.html"},"transcript":{"fr":"https://transcript.vesperlab.dev/?lang=fr","en":"https://transcript.vesperlab.dev/?lang=en"},"visible":{"fr":"https://visible.vesperlab.dev/","en":"https://visible.vesperlab.dev/"},"library":{"fr":"https://library.vesperlab.dev/","en":"https://library.vesperlab.dev/?lang=en"},"blog":{"fr":"https://vesperlab.dev/blog/","en":"https://vesperlab.dev/en/blog/"}},"ui":{"fr":{"logoAria":"Vesper Lab, retour au site","navAria":"Navigation Vesper Lab","groupToggle":"Sous-menu {label}","currentSection":"contient la page actuelle","burgerOpen":"Menu","burgerClose":"Fermer le menu","langAria":"en, English version","themeToLight":"Passer au thème clair","themeToDark":"Passer au thème sombre"},"en":{"logoAria":"Vesper Lab, back to the website","navAria":"Vesper Lab navigation","groupToggle":"{label} submenu","currentSection":"contains the current page","burgerOpen":"Menu","burgerClose":"Close menu","langAria":"fr, version française","themeToLight":"Switch to light theme","themeToDark":"Switch to dark theme"}},"home":{"fr":"https://vesperlab.dev/","en":"https://vesperlab.dev/en/"}};
  var root = document.documentElement;
  var header = document.getElementById('vl-header');
  if (!header) return;
  root.classList.add('vl-js');

  var THEME_KEY = header.getAttribute('data-vl-theme-key') || 'vl-theme';
  var onSubdomain = /(^|\.)vesperlab\.dev$/.test(location.hostname);
  var lang = 'fr';

  // ---------- thème : un seul bouton, sombre <-> clair ----------
  // Sans préférence enregistrée, on suit le système. Au premier clic, on enregistre.
  // Sur *.vesperlab.dev, un cookie partagé (.vesperlab.dev) rend le choix commun à tous les outils.
  function readCookie() {
    var m = /(?:^|; )vl-theme=(dark|light)/.exec(document.cookie);
    return m ? m[1] : null;
  }
  function stored() {
    var v = null;
    if (onSubdomain) v = readCookie();
    if (!v) { try { v = localStorage.getItem(THEME_KEY); } catch (e) {} }
    return v === 'dark' || v === 'light' ? v : null;
  }
  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  function currentTheme() { return stored() || systemTheme(); }
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    updateThemeButton();
  }
  function saveTheme(theme) {
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    if (onSubdomain) document.cookie = 'vl-theme=' + theme + '; domain=.vesperlab.dev; path=/; max-age=31536000; SameSite=Lax; Secure';
  }
  // Outils sans thème clair (data-vl-theme="off") : on ne touche pas au thème.
  var themeOff = header.getAttribute('data-vl-theme') === 'off';
  var themeBtn = header.querySelector('.vl-theme');
  function updateThemeButton() {
    if (!themeBtn) return;
    var cur = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    themeBtn.setAttribute('aria-label', DATA.ui[lang][cur === 'light' ? 'themeToDark' : 'themeToLight']);
  }
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      saveTheme(next);
      applyTheme(next);
      document.dispatchEvent(new CustomEvent('vesper-nav:theme', { detail: { theme: next } }));
    });
  }
  if (!themeOff) applyTheme(currentTheme());
  if (window.matchMedia && !themeOff) {
    var mq = window.matchMedia('(prefers-color-scheme: light)');
    var onSys = function () { if (!stored()) applyTheme(systemTheme()); };
    if (mq.addEventListener) mq.addEventListener('change', onSys);
  }

  // ---------- langue ----------
  function fill(tpl, label) { return tpl.replace('{label}', label); }
  function setLang(next) {
    if (next !== 'fr' && next !== 'en') return;
    lang = next;
    var ui = DATA.ui[lang];
    Array.prototype.forEach.call(header.querySelectorAll('[data-vl]'), function (el) {
      var k = el.getAttribute('data-vl');
      var item = DATA.labels[k];
      if (item) el.textContent = item[lang];
      else if (ui[k] != null) el.textContent = ui[k];
    });
    Array.prototype.forEach.call(header.querySelectorAll('[data-vl-href]'), function (el) {
      var h = DATA.hrefs[el.getAttribute('data-vl-href')];
      if (h) el.setAttribute('href', h[lang]);
    });
    var logo = header.querySelector('.vl-logo');
    if (logo) { logo.setAttribute('aria-label', ui.logoAria); logo.setAttribute('href', DATA.home[lang]); }
    var navEl = header.querySelector('.vl-nav');
    if (navEl) navEl.setAttribute('aria-label', ui.navAria);
    Array.prototype.forEach.call(header.querySelectorAll('.vl-group-btn'), function (b) {
      var lab = fill(ui.groupToggle, DATA.labels[b.getAttribute('data-vl-group')][lang]);
      if (b.getAttribute('data-current') === 'true') lab += ', ' + ui.currentSection;
      b.setAttribute('aria-label', lab);
    });
    var lg = header.querySelector('.vl-lang');
    if (lg) {
      var other = lang === 'fr' ? 'en' : 'fr';
      lg.textContent = other;
      lg.setAttribute('lang', other); lg.setAttribute('hreflang', other);
      lg.setAttribute('aria-label', ui.langAria);
      var u = new URL(location.href); u.searchParams.set('lang', other);
      lg.setAttribute('href', u.search + u.hash);
    }
    syncBurgerLabel();
    updateThemeButton();
  }
  // Le clic sur la pastille de langue : l'outil peut le prendre en charge (changer de langue sans recharger).
  var langLink = header.querySelector('.vl-lang');
  if (langLink) {
    langLink.addEventListener('click', function (e) {
      var target = lang === 'fr' ? 'en' : 'fr';
      var ev = new CustomEvent('vesper-nav:lang', { detail: { lang: target }, cancelable: true });
      if (!document.dispatchEvent(ev)) e.preventDefault(); // l'outil s'en occupe
    });
  }

  // ---------- sections dépliables (Tools, School) ----------
  // Sur grand écran, une seule section est ouverte à la fois : sinon la ligne déborde et la langue
  // et le thème passent dessous. La section qui contient la page visitée garde un soulignement
  // même fermée, et son nom accessible le dit.
  var groupBtns = Array.prototype.slice.call(header.querySelectorAll('.vl-group-btn'));
  var wide = window.matchMedia ? window.matchMedia('(min-width:860px)') : { matches: true };
  function subOf(btn) { return document.getElementById(btn.getAttribute('aria-controls')); }
  groupBtns.forEach(function (btn) {
    var sub = subOf(btn);
    if (sub && sub.querySelector('[aria-current="page"]')) btn.setAttribute('data-current', 'true');
  });
  function setOpen(btn, open) {
    btn.setAttribute('aria-expanded', String(open));
    var sub = subOf(btn);
    if (sub) sub.classList.toggle('is-open', open);
    if (open && wide.matches) groupBtns.forEach(function (other) {
      if (other !== btn && other.getAttribute('aria-expanded') === 'true') setOpen(other, false);
    });
  }
  groupBtns.forEach(function (btn) {
    setOpen(btn, btn.getAttribute('aria-expanded') === 'true'); // état initial : celui du HTML
    btn.addEventListener('click', function () { setOpen(btn, btn.getAttribute('aria-expanded') !== 'true'); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { setOpen(btn, false); }
    });
  });

  // ---------- burger mobile ----------
  var burger = document.getElementById('vl-burger');
  var panel = document.getElementById('vl-panel');
  function syncBurgerLabel() {
    if (!burger) return;
    var open = burger.getAttribute('aria-expanded') === 'true';
    var lab = burger.querySelector('.vl-sr');
    if (lab) lab.textContent = DATA.ui[lang][open ? 'burgerClose' : 'burgerOpen'];
  }
  if (burger && panel) {
    var iOpen = burger.querySelector('.vl-i-burger'), iClose = burger.querySelector('.vl-i-close');
    var setBurger = function (open) {
      burger.setAttribute('aria-expanded', String(open));
      panel.classList.toggle('is-open', open);
      if (iOpen) iOpen.hidden = open;
      if (iClose) iClose.hidden = !open;
      syncBurgerLabel();
    };
    burger.addEventListener('click', function () { setBurger(burger.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') { setBurger(false); burger.focus(); }
    });
  }

  // ---------- API pour l'outil hôte ----------
  window.VesperNav = { setLang: setLang, getTheme: function () { return root.getAttribute('data-theme'); } };
  setLang((root.getAttribute('lang') || 'fr').slice(0, 2) === 'en' ? 'en' : 'fr');
})();

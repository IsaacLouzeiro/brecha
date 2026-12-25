// Brecha — field guide language switch (v0.7.0).
// Reads `brecha.lang` (the same localStorage key the app uses; default en),
// shows the matching [data-lang-block], sets <html lang>, and wires the EN /
// PT-BR toggle buttons. Nothing else runs here: no network, no tracking.
(function () {
  'use strict';

  var STORAGE_KEY = 'brecha.lang';
  var DEFAULT_LANG = 'en';
  var LANGS = ['en', 'pt-BR'];
  var BLOCK_SELECTOR = '[data-lang-block]';
  var BUTTON_SELECTOR = '[data-lang]';

  function normalize(value) {
    return LANGS.indexOf(value) === -1 ? DEFAULT_LANG : value;
  }

  function readLang() {
    try {
      var stored = window.localStorage.getItem(STORAGE_KEY);
      return normalize(stored);
    } catch (err) {
      return DEFAULT_LANG;
    }
  }

  function writeLang(lang) {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch (err) {
      /* storage unavailable (private mode, quota, disabled) — the page still switches */
    }
  }

  function applyLang(lang) {
    var active = normalize(lang);
    document.documentElement.lang = active;

    var blocks = document.querySelectorAll(BLOCK_SELECTOR);
    for (var i = 0; i < blocks.length; i += 1) {
      if (blocks[i].getAttribute('data-lang-block') === active) {
        blocks[i].removeAttribute('hidden');
      } else {
        blocks[i].setAttribute('hidden', '');
      }
    }

    var buttons = document.querySelectorAll(BUTTON_SELECTOR);
    for (var j = 0; j < buttons.length; j += 1) {
      var pressed = buttons[j].getAttribute('data-lang') === active;
      buttons[j].setAttribute('aria-pressed', pressed ? 'true' : 'false');
    }
  }

  var buttons = document.querySelectorAll(BUTTON_SELECTOR);
  for (var k = 0; k < buttons.length; k += 1) {
    buttons[k].addEventListener('click', function (event) {
      var next = normalize(event.currentTarget.getAttribute('data-lang'));
      writeLang(next);
      applyLang(next);
    });
  }

  // Section ids exist in both languages (`en-…` / `pt-…`). A link to a section of the
  // hidden block would land at the top, so go to the same section in the active one.
  function followHash() {
    var match = /^#(en|pt)-(.+)$/.exec(window.location.hash);
    if (!match) return;
    var prefix = document.documentElement.lang === 'pt-BR' ? 'pt' : 'en';
    if (match[1] === prefix) return;
    var target = document.getElementById(prefix + '-' + match[2]);
    if (!target) return;
    window.history.replaceState(null, '', '#' + target.id);
    target.scrollIntoView();
  }

  applyLang(readLang());
  followHash();
})();

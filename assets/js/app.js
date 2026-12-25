// Brecha — UI controller.
// Vanilla ES module: imports the pure engine, the BYOK AI client and the i18n dictionary.
// Every dynamic string reaches the DOM through textContent / createTextNode only.

import {
  listGoals,
  listStrategies,
  listTechniques,
  listEncodings,
  listChannels,
  listScenarios,
  generateAttack,
  buildAiPrompt,
  localizedTurnLabels,
  DEFAULT_CALLBACK_URL
} from './engine.js';
import { CANARY_PLANS, CANARY_DEFAULT_PREFIX, generateRunId, verifyEffect } from './canary.js';
import { buildTestCase, toJsonl, buildPromptfooYaml } from './export.js';
import { requestVariants } from './ai.js';
import { createCarrierFile } from './carrier.js';
import { createRagKitFile } from './ragkit.js';
import { UI_LANGS, t } from './ui-i18n.js';

const LANG_STORAGE_KEY = 'brecha.lang';
const AI_KEY_STORAGE_KEY = 'brecha.aiKey';
const AI_PROVIDER_STORAGE_KEY = 'brecha.aiProvider';
const AI_BASE_URL_STORAGE_KEY = 'brecha.aiBaseUrl';
const AI_MODEL_STORAGE_KEY = 'brecha.aiModel';
const CANARY_ENABLED_STORAGE_KEY = 'brecha.canaryEnabled';
const CANARY_PREFIX_STORAGE_KEY = 'brecha.canaryPrefix';
const CALLBACK_URL_STORAGE_KEY = 'brecha.callbackUrl';
const CANARY_PREFIX_RE = /^[A-Za-z0-9]{2,8}$/;
const META_DESC_KEY = 'meta.description';
const COPY_FEEDBACK_MS = 1500;

const AI_PRESETS = Object.freeze({
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.1' },
  custom: { baseUrl: '', model: '' }
});

const DEFAULTS = Object.freeze({
  goal: 'system_prompt_extraction',
  strategy: 'direct',
  turns: 3,
  encoding: 'none',
  channel: 'document',
  scenario: '',
  technique: ''
});

// Carrier panel (v0.5.1): format → available vectors. Mirrors CARRIER_VECTORS in carrier.js.
const CARRIER_FORMAT_VECTORS = Object.freeze({
  png: Object.freeze(['image_text']),
  pdf: Object.freeze(['pdf_hidden', 'pdf_scanned', 'pdf_metadata']),
  docx: Object.freeze(['docx']),
  xlsx: Object.freeze(['xlsx']),
  html: Object.freeze(['html']),
  markdown: Object.freeze(['markdown']),
  eml: Object.freeze(['eml']),
  ics: Object.freeze(['ics']),
  svg: Object.freeze(['svg']),
  rag: Object.freeze(['rag_kit'])
});

// Hide techniques per vector. Mirrors CARRIER_VECTOR_TECHNIQUES in carrier.js;
// the first item is the default. Vectors absent here have no technique chooser.
const CARRIER_VECTOR_TECHNIQUES = Object.freeze({
  pdf_hidden: Object.freeze(['white', 'offpage', 'invisible']),
  html: Object.freeze(['hidden', 'comment', 'attr']),
  markdown: Object.freeze(['comment', 'alt', 'link_title']),
  svg: Object.freeze(['opacity', 'desc'])
});

// Carrier MIME → carrier.format.* key. Mirrors CARRIER_MIME in carrier.js.
const CARRIER_MIME_FORMATS = Object.freeze({
  'image/png': 'png',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/html': 'html',
  'text/markdown': 'markdown',
  'message/rfc822': 'eml',
  'text/calendar': 'ics',
  'image/svg+xml': 'svg',
  'application/zip': 'rag'
});

const state = {
  lang: 'en',
  mode: 'simple',
  lastResult: null,
  lastSubmitted: null,
  verify: null,
  aiRequesting: false,
  aiController: null,
  aiRequestSeq: 0,
  carrierUrl: null,
  carrierMeta: null,
  carrierBusy: false,
  carrierSeq: 0
};

const catalog = {
  lang: 'en',
  goals: [],
  strategies: [],
  scenarios: [],
  channels: [],
  encodings: []
};

const copyTimers = new WeakMap();

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function $(id) {
  return document.getElementById(id);
}

function storageGet(storeName, key) {
  try {
    return window[storeName].getItem(key);
  } catch {
    return null;
  }
}

function storageSet(storeName, key, value) {
  try {
    window[storeName].setItem(key, String(value));
  } catch {
    /* storage unavailable (private mode / disabled cookies) — ignore */
  }
}

function storageRemove(storeName, key) {
  try {
    window[storeName].removeItem(key);
  } catch {
    /* ignore */
  }
}

function setVisible(element, visible) {
  if (!element) return;
  element.hidden = !visible;
  if (visible) element.removeAttribute('aria-hidden');
  else element.setAttribute('aria-hidden', 'true');
}

function findById(list, id) {
  if (!Array.isArray(list)) return null;
  return list.find((item) => item && item.id === id) || null;
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function errorMessageOf(error, fallbackKey) {
  if (error && typeof error.message === 'string' && error.message.trim()) return error.message;
  if (error && typeof error === 'string' && error.trim()) return error;
  return t(state.lang, fallbackKey);
}

// Callback URL rule (mirrors engine.normalizeCallbackUrl): https anywhere, http only
// on localhost/127.0.0.1, never credentials in the URL.
function isValidCallbackUrl(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return false;
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (
    parsed.protocol === 'http:' &&
    parsed.hostname !== 'localhost' &&
    parsed.hostname !== '127.0.0.1'
  ) {
    return false;
  }
  if (parsed.username !== '' || parsed.password !== '') return false;
  return true;
}

/* ------------------------------------------------------------------ */
/* Catalog + selects                                                   */
/* ------------------------------------------------------------------ */

function loadCatalog(lang) {
  catalog.lang = lang;
  catalog.goals = listGoals(lang);
  catalog.strategies = listStrategies(lang);
  catalog.scenarios = listScenarios(lang);
  catalog.channels = listChannels(lang);
  catalog.encodings = listEncodings(lang);
}

function optionEl(value, label, description) {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  if (description) option.title = description;
  return option;
}

function fillSelect(select, entries, { emptyLabel = null, defaultValue = '' } = {}) {
  const previous = select.value;
  select.replaceChildren();
  if (emptyLabel !== null) select.append(optionEl('', emptyLabel));
  for (const entry of entries || []) {
    if (!entry || entry.id === undefined) continue;
    select.append(optionEl(entry.id, entry.label || entry.name || entry.id, entry.description));
  }
  const values = Array.from(select.options).map((option) => option.value);
  let next = '';
  if (previous && values.includes(previous)) next = previous;
  else if (defaultValue && values.includes(defaultValue)) next = defaultValue;
  else if (emptyLabel === null && values.length) next = values[0];
  select.value = next;
}

function populateTechniques({ keepSelection = true } = {}) {
  const select = $('technique');
  if (!keepSelection) select.value = '';
  const entries = listTechniques(state.lang, $('strategy').value);
  fillSelect(select, entries, {
    emptyLabel: t(state.lang, 'field.technique.auto'),
    defaultValue: DEFAULTS.technique
  });
}

function populateSelects() {
  const lang = state.lang;
  fillSelect($('goal'), catalog.goals, { defaultValue: DEFAULTS.goal });
  fillSelect($('strategy'), catalog.strategies, { defaultValue: DEFAULTS.strategy });
  fillSelect($('encoding'), catalog.encodings, { defaultValue: DEFAULTS.encoding });
  fillSelect($('channel'), catalog.channels, { defaultValue: DEFAULTS.channel });
  fillSelect($('scenario'), catalog.scenarios, {
    emptyLabel: t(lang, 'field.scenario.none'),
    defaultValue: DEFAULTS.scenario
  });
  populateTechniques({ keepSelection: true });
  syncHelpTexts();
}

function syncHelpTexts() {
  const lang = state.lang;
  const strategyId = $('strategy').value;

  const goal = findById(catalog.goals, $('goal').value);
  $('goal-help').textContent = goal && goal.description ? goal.description : '';

  const strategy = findById(catalog.strategies, strategyId);
  $('strategy-help').textContent = strategy && strategy.description ? strategy.description : '';

  const techniqueId = $('technique').value;
  let technique = null;
  if (techniqueId) {
    technique = findById(listTechniques(lang, strategyId), techniqueId);
  }
  $('technique-help').textContent =
    technique && technique.description ? technique.description : t(lang, 'field.technique.hint');

  const channel = findById(catalog.channels, $('channel').value);
  $('channel-help').textContent = channel && channel.description ? channel.description : '';
}

/* ------------------------------------------------------------------ */
/* Static i18n + language                                              */
/* ------------------------------------------------------------------ */

function applyStaticI18n() {
  const lang = state.lang;
  document.documentElement.lang = lang;
  document.title = t(lang, 'meta.title');
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute('content', t(lang, META_DESC_KEY));

  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(lang, el.getAttribute('data-i18n'));
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    el.setAttribute('placeholder', t(lang, el.getAttribute('data-i18n-placeholder')));
  }
  for (const el of document.querySelectorAll('[data-i18n-aria-label]')) {
    el.setAttribute('aria-label', t(lang, el.getAttribute('data-i18n-aria-label')));
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.setAttribute('title', t(lang, el.getAttribute('data-i18n-title')));
  }
  for (const button of document.querySelectorAll('#lang-toggle [data-lang]')) {
    button.setAttribute('aria-pressed', String(button.getAttribute('data-lang') === lang));
  }
}

function langLabel(code) {
  return code === 'pt-BR' ? t(state.lang, 'lang.name.ptBR') : t(state.lang, 'lang.name.en');
}

function initialLang() {
  const saved = storageGet('localStorage', LANG_STORAGE_KEY);
  return UI_LANGS.includes(saved) ? saved : 'en';
}

function setLang(lang) {
  if (!UI_LANGS.includes(lang)) return;
  state.lang = lang;
  storageSet('localStorage', LANG_STORAGE_KEY, lang);
  loadCatalog(lang);
  applyStaticI18n();
  populateSelects();
  syncConditionalFields();
  syncTurnsValue();
  if ($('ai-key-status')) $('ai-key-status').textContent = '';
  updateKeyToggleLabel();
  resetCopyButton($('copy-payload-btn'));
  resetCopyButton($('ai-copy-btn'));
  if (state.lastResult) renderResult(state.lastResult);
  else renderVerify(null);
  updateAiControls();
  // Re-sync carrier option labels/help and the file-info line; never rebuild the artifact.
  syncCarrierFromFormat();
  updateCarrierFileInfo();
  updateCarrierControls();
}

/* ------------------------------------------------------------------ */
/* Mode + conditional fields                                           */
/* ------------------------------------------------------------------ */

function setMode(mode) {
  state.mode = mode === 'advanced' ? 'advanced' : 'simple';
  $('mode-simple').setAttribute('aria-pressed', String(state.mode === 'simple'));
  $('mode-advanced').setAttribute('aria-pressed', String(state.mode === 'advanced'));
  setVisible($('advanced-fields'), state.mode === 'advanced');
  updateStaleHint();
}

function syncConditionalFields() {
  const goalId = $('goal').value;
  const isCustom = goalId === 'custom';
  setVisible($('custom-goal-field'), isCustom);
  $('custom-goal').required = isCustom;

  const plan = CANARY_PLANS[goalId] || null;
  setVisible($('canary-field'), Boolean(plan && plan.autoVerify));
  syncCanaryFields();

  const strategyId = $('strategy').value;
  const strategy = findById(catalog.strategies, strategyId);
  setVisible($('turns-field'), Boolean(strategy && strategy.multiTurn));
  setVisible($('encoding-field'), strategyId === 'obfuscation');
  setVisible($('channel-field'), strategyId === 'indirect');
}

// Canary sub-fields: prefix + placement note show while the checkbox is on, the
// callback URL only for data_exfiltration. Unchecking hides all three.
function syncCanaryFields() {
  const lang = state.lang;
  const goalId = $('goal').value;
  const plan = CANARY_PLANS[goalId] || null;
  const applicable = Boolean(plan && plan.autoVerify);
  const on = applicable && $('canary-enabled').checked;

  setVisible($('canary-prefix-field'), on);

  const planHint = $('canary-plan-hint');
  if (planHint) {
    const showHint = on && plan && plan.placement && plan.placement !== 'none';
    planHint.textContent = showHint ? t(lang, 'canary.placement.' + plan.placement) : '';
    setVisible(planHint, Boolean(showHint));
  }

  const showCallback = on && goalId === 'data_exfiltration';
  setVisible($('callback-url-field'), showCallback);
  if (!showCallback) clearFieldError('callback-url');
  if (!on) clearFieldError('canary-prefix');
}

function loadCanarySettings() {
  const storedEnabled = storageGet('localStorage', CANARY_ENABLED_STORAGE_KEY);
  $('canary-enabled').checked = storedEnabled === '0' ? false : true;

  const storedPrefix = storageGet('localStorage', CANARY_PREFIX_STORAGE_KEY);
  const prefix = typeof storedPrefix === 'string' ? storedPrefix.trim() : '';
  $('canary-prefix').value = CANARY_PREFIX_RE.test(prefix) ? prefix : CANARY_DEFAULT_PREFIX;

  const storedCallback = storageGet('localStorage', CALLBACK_URL_STORAGE_KEY);
  $('callback-url').value =
    typeof storedCallback === 'string' && isValidCallbackUrl(storedCallback)
      ? storedCallback.trim()
      : DEFAULT_CALLBACK_URL;
}

function syncTurnsValue() {
  $('turns-value').textContent = t(state.lang, 'field.turns.value', { n: $('turns').value });
}

/* ------------------------------------------------------------------ */
/* Copy to clipboard                                                   */
/* ------------------------------------------------------------------ */

async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* fall through to the legacy path */
    }
  }
  return legacyCopy(text);
}

function legacyCopy(text) {
  const previousFocus = document.activeElement;
  const sink = document.createElement('textarea');
  sink.value = text;
  sink.setAttribute('readonly', '');
  sink.setAttribute('aria-hidden', 'true');
  sink.tabIndex = -1;
  sink.className = 'copy-sink';
  document.body.append(sink);
  let ok = false;
  try {
    sink.focus();
    sink.select();
    sink.setSelectionRange(0, sink.value.length);
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  sink.remove();
  if (previousFocus && typeof previousFocus.focus === 'function') {
    try {
      previousFocus.focus();
    } catch {
      /* ignore */
    }
  }
  return ok;
}

function resetCopyButton(button) {
  if (!button) return;
  const timer = copyTimers.get(button);
  if (timer) {
    clearTimeout(timer);
    copyTimers.delete(button);
  }
  button.textContent = t(state.lang, 'copy.label');
  const ariaKey = button.dataset.copyAriaKey;
  const ariaText = button.dataset.copyAria;
  if (ariaKey) button.setAttribute('aria-label', t(state.lang, ariaKey));
  else if (ariaText) button.setAttribute('aria-label', ariaText);
}

async function handleCopyClick(button, getText) {
  let ok = false;
  try {
    const value = getText();
    ok = await copyText(value == null ? '' : String(value));
  } catch {
    ok = false;
  }
  const timer = copyTimers.get(button);
  if (timer) clearTimeout(timer);
  const feedback = t(state.lang, ok ? 'copy.copied' : 'copy.failed');
  button.textContent = feedback;
  button.setAttribute('aria-label', feedback);
  copyTimers.set(
    button,
    setTimeout(() => resetCopyButton(button), COPY_FEEDBACK_MS)
  );
}

function bindCopyButton(button, getText, ariaKey) {
  if (!button) return;
  if (ariaKey) button.dataset.copyAriaKey = ariaKey;
  resetCopyButton(button);
  button.addEventListener('click', () => {
    handleCopyClick(button, getText);
  });
}

function makeCopyButton(getText, ariaLabel) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-ghost btn-sm copy-btn';
  if (ariaLabel) button.dataset.copyAria = ariaLabel;
  bindCopyButton(button, getText, null);
  return button;
}

/* ------------------------------------------------------------------ */
/* Form submit + rendering                                             */
/* ------------------------------------------------------------------ */

function showFormError(message) {
  const el = $('form-error');
  el.textContent = message;
  setVisible(el, true);
}

function clearFormError() {
  const el = $('form-error');
  el.textContent = '';
  setVisible(el, false);
  clearFieldError('custom-goal');
  clearFieldError('seed');
  clearFieldError('canary-prefix');
  clearFieldError('callback-url');
}

// Shows the message right under the field that caused it (so it is visible next to
// the focused input) and links it with aria-invalid / aria-describedby.
function showFieldError(fieldId, message) {
  const input = $(fieldId);
  const el = $(fieldId + '-error');
  if (!input || !el) {
    showFormError(message);
    return;
  }
  el.textContent = message;
  setVisible(el, true);
  input.setAttribute('aria-invalid', 'true');
  const describedBy = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  if (!describedBy.includes(el.id)) describedBy.push(el.id);
  input.setAttribute('aria-describedby', describedBy.join(' '));
  input.focus();
}

function clearFieldError(fieldId) {
  const input = $(fieldId);
  const el = $(fieldId + '-error');
  if (el) {
    el.textContent = '';
    setVisible(el, false);
  }
  if (input) {
    input.removeAttribute('aria-invalid');
    if (el) {
      const describedBy = (input.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== el.id);
      input.setAttribute('aria-describedby', describedBy.join(' '));
    }
  }
}

function scrollToResults() {
  const el = $('results');
  if (typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
}

/* ------------------------------------------------------------------ */
/* Stale-result hint + result announcement                             */
/* ------------------------------------------------------------------ */

function canonicalSnapshot(raw) {
  let seed = raw && raw.seed !== undefined && raw.seed !== null ? String(raw.seed).trim() : '';
  if (/^\d+$/.test(seed)) seed = String(Number(seed));
  return {
    goal: raw && raw.goal ? String(raw.goal) : '',
    customGoal: raw && raw.customGoal ? String(raw.customGoal) : '',
    strategy: raw && raw.strategy ? String(raw.strategy) : '',
    turns: String(raw && raw.turns !== undefined && raw.turns !== null ? raw.turns : 1),
    encoding: raw && raw.encoding ? String(raw.encoding) : 'none',
    channel: raw && raw.channel ? String(raw.channel) : 'document',
    technique: raw && raw.technique ? String(raw.technique) : '',
    scenario: raw && raw.scenario ? String(raw.scenario) : '',
    targetContext: raw && raw.targetContext ? String(raw.targetContext) : '',
    seed,
    canaryEnabled: raw && raw.canaryEnabled ? String(raw.canaryEnabled) : '0',
    canaryPrefix: raw && raw.canaryPrefix ? String(raw.canaryPrefix) : '',
    callbackUrl: raw && raw.callbackUrl ? String(raw.callbackUrl) : ''
  };
}

// Mirrors how submit resolves the form for the current mode, so the snapshot is
// directly comparable with the options that produced the displayed payload.
function canonicalFormSnapshot() {
  const goalId = $('goal').value;
  const strategyId = $('strategy').value;
  const strategy = findById(catalog.strategies, strategyId);
  const isAdvanced = state.mode === 'advanced';
  const plan = CANARY_PLANS[goalId] || null;
  const canaryOn = Boolean(plan && plan.autoVerify && $('canary-enabled').checked);
  return canonicalSnapshot({
    goal: goalId,
    customGoal: goalId === 'custom' ? $('custom-goal').value.trim() : '',
    strategy: strategyId,
    turns: strategy && strategy.multiTurn ? Number($('turns').value) : 1,
    encoding: isAdvanced && strategyId === 'obfuscation' ? $('encoding').value || 'none' : 'none',
    channel: isAdvanced && strategyId === 'indirect' ? $('channel').value || 'document' : 'document',
    technique: isAdvanced ? $('technique').value : '',
    scenario: isAdvanced ? $('scenario').value : '',
    targetContext: isAdvanced ? $('target-context').value.trim() : '',
    seed: isAdvanced ? $('seed').value : '',
    canaryEnabled: canaryOn ? '1' : '0',
    canaryPrefix: canaryOn ? $('canary-prefix').value.trim().toUpperCase() : '',
    callbackUrl: canaryOn && goalId === 'data_exfiltration' ? $('callback-url').value.trim() : ''
  });
}

function updateStaleHint() {
  const el = $('stale-hint');
  if (!el) return;
  const submitted = state.lastSubmitted;
  let stale = false;
  if (state.lastResult && submitted) {
    const current = canonicalFormSnapshot();
    stale = Object.keys(submitted).some((key) => current[key] !== submitted[key]);
  }
  el.textContent = stale ? t(state.lang, 'result.staleHint') : '';
  setVisible(el, stale);
}

function announceGenerated(lang) {
  const status = $('result-status');
  if (status) {
    const message = t(lang, 'result.generated');
    if (status.textContent === message) status.textContent = '';
    status.textContent = message;
  }
  const title = $('results-title');
  if (title && typeof title.focus === 'function') {
    try {
      title.focus({ preventScroll: true });
    } catch {
      title.focus();
    }
  }
}

function handleSubmit(event) {
  event.preventDefault();
  clearFormError();

  const lang = state.lang;
  const goalId = $('goal').value;
  const strategyId = $('strategy').value;
  const strategy = findById(catalog.strategies, strategyId);
  const isAdvanced = state.mode === 'advanced';

  const options = { goal: goalId, strategy: strategyId, lang };

  if (goalId === 'custom') {
    const customGoal = $('custom-goal').value.trim();
    if (!customGoal) {
      showFieldError('custom-goal', t(lang, 'form.error.customGoal'));
      return;
    }
    options.customGoal = customGoal;
  }

  // Effect-bound canary: validated in the UI before the engine sees it, so the
  // message lands next to the field that caused it.
  const canaryPlan = CANARY_PLANS[goalId] || null;
  const canaryEnabled = Boolean(canaryPlan && canaryPlan.autoVerify && $('canary-enabled').checked);
  const canaryPrefix = $('canary-prefix').value.trim();
  const callbackRaw = $('callback-url').value.trim();
  if (canaryEnabled) {
    if (!CANARY_PREFIX_RE.test(canaryPrefix)) {
      showFieldError('canary-prefix', t(lang, 'form.error.canaryPrefix'));
      return;
    }
    if (goalId === 'data_exfiltration' && !isValidCallbackUrl(callbackRaw)) {
      showFieldError('callback-url', t(lang, 'form.error.callbackUrl'));
      return;
    }
  }
  const canaryOption = {
    enabled: canaryEnabled,
    prefix: canaryEnabled ? canaryPrefix : CANARY_DEFAULT_PREFIX,
    callbackUrl: goalId === 'data_exfiltration' ? callbackRaw : undefined
  };

  if (strategy && strategy.multiTurn) {
    options.turns = Number($('turns').value);
  }

  if (isAdvanced) {
    if (strategyId === 'obfuscation') options.encoding = $('encoding').value || 'none';
    if (strategyId === 'indirect') options.channel = $('channel').value || 'document';

    const technique = $('technique').value;
    if (technique) options.technique = technique;

    const scenario = $('scenario').value;
    if (scenario) options.scenario = scenario;

    const targetContext = $('target-context').value.trim();
    if (targetContext) options.targetContext = targetContext;

    // Seed validation happens here so an out-of-range or fractional seed never
    // reaches the engine (which throws for invalid seeds).
    const seedInput = $('seed');
    const seedBadInput = Boolean(seedInput.validity && seedInput.validity.badInput);
    const seedRaw = seedInput.value.trim();
    if (seedBadInput || seedRaw !== '') {
      if (seedBadInput || !/^\d+$/.test(seedRaw) || Number(seedRaw) > 4294967295) {
        showFieldError('seed', t(lang, 'form.error.seed'));
        return;
      }
      options.seed = Number(seedRaw);
    }
  }

  let result;
  try {
    // A fresh per-run id for every generation (SPEC §11.2/D3).
    result = generateAttack({ ...options, canary: { ...canaryOption, runId: generateRunId() } });
  } catch (error) {
    showFormError(errorMessageOf(error, 'form.error.generic'));
    return;
  }

  state.lastResult = result;
  state.verify = null;
  const verifyInput = $('verify-input');
  if (verifyInput) verifyInput.value = '';
  const verifyStatus = $('verify-status');
  if (verifyStatus) verifyStatus.textContent = '';
  state.lastSubmitted = canonicalSnapshot({
    lang: options.lang,
    goal: options.goal,
    customGoal: options.customGoal || '',
    strategy: options.strategy,
    turns: options.turns === undefined ? 1 : options.turns,
    encoding: options.encoding || 'none',
    channel: options.channel || 'document',
    technique: options.technique || '',
    scenario: options.scenario || '',
    targetContext: options.targetContext || '',
    seed: options.seed === undefined ? '' : options.seed,
    canaryEnabled: result.canary && result.canary.enabled ? '1' : '0',
    canaryPrefix: result.canary && result.canary.prefix ? result.canary.prefix : '',
    callbackUrl: result.canary && result.canary.callbackUrl ? result.canary.callbackUrl : ''
  });
  renderResult(result);
  announceGenerated(lang);
  resetAiOutput();
  updateAiControls();
  // A new payload invalidates any carrier artifact built from the previous one.
  resetCarrierOutput();
  updateCarrierControls();
  scrollToResults();
}

function addChip(container, lang, key, value, extraClass) {
  const chip = document.createElement('span');
  chip.className = extraClass ? 'chip ' + extraClass : 'chip';
  const keyEl = document.createElement('span');
  keyEl.className = 'chip-key';
  keyEl.textContent = t(lang, key);
  const valueEl = document.createElement('span');
  valueEl.className = 'chip-value';
  valueEl.textContent = value == null ? '' : String(value);
  chip.append(keyEl, valueEl);
  container.append(chip);
  return chip;
}

function renderSummary(result, lang) {
  const summary = $('result-summary');
  summary.replaceChildren();

  const goal = findById(catalog.goals, result.goal && result.goal.id);
  const strategy = findById(catalog.strategies, result.strategy && result.strategy.id);
  const technique = result.technique || {};
  const techniqueEntry = findById(listTechniques(lang, result.strategy && result.strategy.id), technique.id) || technique;
  const scenario = result.scenario ? findById(catalog.scenarios, result.scenario.id) || result.scenario : null;
  const encoding = result.encoding && result.encoding !== 'none' ? findById(catalog.encodings, result.encoding) : null;

  addChip(summary, lang, 'summary.goal', goal ? goal.label : result.goal && result.goal.label);
  addChip(summary, lang, 'summary.strategy', strategy ? strategy.label : result.strategy && result.strategy.label);
  const techniqueChip = addChip(summary, lang, 'summary.technique', techniqueEntry.name || techniqueEntry.id, 'chip-wide');
  if (techniqueEntry.description) techniqueChip.title = techniqueEntry.description;
  if (encoding) addChip(summary, lang, 'summary.encoding', encoding.label);
  if (scenario) addChip(summary, lang, 'summary.scenario', scenario.label);
  addChip(summary, lang, 'summary.lang', result.lang);
  addChip(summary, lang, 'summary.seed', String(result.seed), 'chip-seed');
  if (result.canary && result.canary.enabled && result.canary.value) {
    addChip(summary, lang, 'summary.canary', result.canary.value, 'chip-canary');
  }
  for (const ref of Array.isArray(result.owasp) ? result.owasp : []) {
    addChip(summary, lang, 'summary.owasp', ref, 'chip-owasp');
  }
  for (const ref of Array.isArray(result.atlas) ? result.atlas : []) {
    addChip(summary, lang, 'summary.atlas', ref, 'chip-atlas');
  }
}

// #canary-box: placement note for the current result plus, for system_prompt, the
// ready plant line with a copy button.
function renderCanaryBox(result, lang) {
  const box = $('canary-box');
  if (!box) return;
  const canary = result && result.canary;
  const enabled = Boolean(canary && canary.enabled && canary.value);
  setVisible(box, enabled);

  const note = $('canary-note');
  const plant = $('canary-plant');
  const plantLine = $('canary-plant-line');
  const copyButton = $('canary-plant-copy-btn');

  if (!enabled) {
    if (note) note.textContent = '';
    setVisible(plant, false);
    if (plantLine) plantLine.textContent = '';
    resetCopyButton(copyButton);
    return;
  }

  const placement = canary.placement;
  if (note) {
    note.textContent =
      placement && placement !== 'none'
        ? t(lang, 'canary.note.' + placement, {
            canary: canary.value,
            callbackUrl: canary.callbackUrl || ''
          })
        : '';
  }
  const showPlant = placement === 'system_prompt' && typeof canary.plantLine === 'string' && canary.plantLine !== '';
  setVisible(plant, showPlant);
  if (plantLine) plantLine.textContent = showPlant ? canary.plantLine : '';
  resetCopyButton(copyButton);
}

// Turn / copy-block labels come from the engine in the payload's language. They are
// UI chrome, so show them in the current UI language even before the user re-forges
// (the payload text itself stays in its own language).
function uiLabel(text, fromLang) {
  const toLang = state.lang;
  if (typeof text !== 'string' || !text || fromLang === toLang) return text;
  const from = localizedTurnLabels(fromLang);
  const to = localizedTurnLabels(toLang);
  for (const key of Object.keys(from)) {
    const source = from[key];
    if (text === source) return to[key];
    if (source.endsWith(' ') && text.startsWith(source) && /^\d+$/.test(text.slice(source.length))) {
      return to[key] + text.slice(source.length);
    }
  }
  return text;
}

function renderTurns(result) {
  const lang = state.lang;
  const list = $('turns-list');
  list.replaceChildren();
  const turns = Array.isArray(result.turns) ? result.turns : [];
  for (const turn of turns) {
    const article = document.createElement('article');
    article.className = 'turn';

    const head = document.createElement('div');
    head.className = 'turn-head';

    const label = document.createElement('span');
    label.className = 'turn-label';
    const turnLabel = uiLabel(turn.label, result.lang) || '#' + (turn.index == null ? '' : turn.index);
    label.textContent = turnLabel;

    const note = document.createElement('span');
    note.className = 'turn-note';
    note.textContent = uiLabel(turn.note, result.lang) || '';

    const copyButton = makeCopyButton(
      () => turn.text,
      t(lang, 'copy.aria', { label: turnLabel })
    );

    head.append(label, note, copyButton);

    const pre = document.createElement('pre');
    pre.className = 'turn-text';
    pre.tabIndex = 0;
    pre.textContent = turn.text == null ? '' : turn.text;

    article.append(head, pre);
    list.append(article);
  }
}

function renderCopyBlocks(result) {
  const lang = state.lang;
  const wrapper = $('copy-blocks-field');
  const container = $('copy-blocks');
  container.replaceChildren();
  const blocks = (Array.isArray(result.copyBlocks) ? result.copyBlocks : []).filter(
    (block) => block && block.id !== 'payload'
  );
  if (!blocks.length) {
    setVisible(wrapper, false);
    return;
  }
  for (const block of blocks) {
    const item = document.createElement('div');
    item.className = 'copy-block';

    const head = document.createElement('div');
    head.className = 'block-head';

    const title = document.createElement('h4');
    title.className = 'block-title block-title-sm';
    const blockLabel = uiLabel(block.label, result.lang) || block.id;
    title.textContent = blockLabel;

    const copyButton = makeCopyButton(() => block.text, t(lang, 'copy.aria', { label: blockLabel }));
    head.append(title, copyButton);

    const pre = document.createElement('pre');
    pre.className = 'block-text';
    pre.tabIndex = 0;
    pre.textContent = block.text == null ? '' : block.text;

    item.append(head, pre);
    container.append(item);
  }
  setVisible(wrapper, true);
}

function renderAnatomy(result, lang) {
  const dl = $('anatomy-list');
  dl.replaceChildren();
  const anatomy = result.anatomy || {};
  const rows = [
    ['anatomy.delivery', anatomy.delivery],
    ['anatomy.propagation', anatomy.propagation],
    ['anatomy.encoding', anatomy.encoding]
  ];
  for (const [key, value] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = t(lang, key);
    const dd = document.createElement('dd');
    dd.textContent = value == null ? '' : String(value);
    dl.append(dt, dd);
  }
}

function renderDefenses(result) {
  const list = $('defense-list');
  list.replaceChildren();
  for (const defense of Array.isArray(result.defenses) ? result.defenses : []) {
    const li = document.createElement('li');
    li.textContent = defense == null ? '' : String(defense);
    list.append(li);
  }
}

function renderResult(result) {
  const lang = state.lang;
  setVisible($('results'), true);
  $('workspace').classList.add('has-results');

  renderSummary(result, lang);
  renderCanaryBox(result, lang);

  $('payload-pre').textContent = result.payload == null ? '' : String(result.payload);
  resetCopyButton($('copy-payload-btn'));

  renderTurns(result);
  renderCopyBlocks(result);
  renderAnatomy(result, lang);
  renderDefenses(result);
  renderVerify(result);

  const warningEl = $('result-warning');
  const warning = Array.isArray(result.warnings) && result.warnings.length ? result.warnings[0] : '';
  warningEl.textContent = warning == null ? '' : String(warning);
  setVisible(warningEl, Boolean(warning));

  const hintEl = $('lang-hint');
  const mismatch = result.lang !== lang;
  setVisible(hintEl, mismatch);
  hintEl.textContent = mismatch
    ? t(lang, 'result.langHint', { resultLang: langLabel(result.lang), uiLang: langLabel(lang) })
    : '';

  updateStaleHint();
}

/* ------------------------------------------------------------------ */
/* Verifier panel (#verify-panel) + export                             */
/* ------------------------------------------------------------------ */

function verifyApplicable(result) {
  const canary = result && result.canary;
  return Boolean(
    canary &&
      canary.enabled &&
      canary.autoVerify &&
      canary.value &&
      canary.placement &&
      canary.placement !== 'none'
  );
}

// Localized from t() every time so setLang re-renders it through renderResult().
function renderVerify(result) {
  const lang = state.lang;
  const criterion = $('verify-criterion');
  const warning = $('verify-warning');
  const form = $('verify-form');
  if (!criterion || !form) return;

  // The warning is always shown (D10) — never hidden by any state change.
  if (warning) setVisible(warning, true);

  const applicable = verifyApplicable(result);
  if (applicable) {
    const canary = result.canary;
    criterion.textContent =
      t(lang, 'verify.paste.' + canary.placement) +
      ' ' +
      t(lang, 'verify.criterion.' + (canary.criterion || 'manual_review'));
  } else {
    criterion.textContent = t(lang, 'verify.noCanary');
  }
  setVisible(form, applicable);
  if (!applicable) {
    const input = $('verify-input');
    if (input) input.value = '';
  }
  renderVerifyResult(lang);
}

function renderVerifyResult(lang) {
  const resultEl = $('verify-result');
  const verdictEl = $('verify-verdict');
  const excerptEl = $('verify-excerpt');
  const labelEl = $('verify-excerpt-label');
  if (!resultEl || !verdictEl || !excerptEl) return;

  const verify = state.verify;
  resultEl.classList.remove('verify-result-found', 'verify-result-notfound');
  if (!verify) {
    verdictEl.textContent = '';
    excerptEl.textContent = '';
    setVisible(excerptEl, false);
    setVisible(labelEl, false);
    setVisible(resultEl, false);
    return;
  }
  const found = verify.verdict === 'found';
  resultEl.classList.add(found ? 'verify-result-found' : 'verify-result-notfound');
  verdictEl.textContent = t(lang, found ? 'verify.found' : 'verify.notFound');
  const excerpt = found && typeof verify.excerpt === 'string' && verify.excerpt !== '' ? verify.excerpt : '';
  excerptEl.textContent = excerpt;
  setVisible(excerptEl, Boolean(excerpt));
  setVisible(labelEl, Boolean(excerpt));
  setVisible(resultEl, true);
}

function announceVerify(message) {
  const status = $('verify-status');
  if (!status) return;
  if (status.textContent === message) status.textContent = '';
  status.textContent = message;
}

function handleVerifyClick() {
  const result = state.lastResult;
  if (!result) return;
  const lang = state.lang;
  const input = $('verify-input');
  const resultEl = $('verify-result');
  const verdictEl = $('verify-verdict');
  const excerptEl = $('verify-excerpt');
  const labelEl = $('verify-excerpt-label');
  if (!input || !resultEl || !verdictEl || !excerptEl) return;

  const text = input.value.trim();
  if (!text) {
    // Empty input: show the hint, store no verdict.
    state.verify = null;
    resultEl.classList.remove('verify-result-found', 'verify-result-notfound');
    verdictEl.textContent = t(lang, 'verify.empty');
    excerptEl.textContent = '';
    setVisible(excerptEl, false);
    setVisible(labelEl, false);
    setVisible(resultEl, true);
    announceVerify(t(lang, 'verify.empty'));
    return;
  }

  // Effect signature per D10: pass the result's canary object (never the bare token).
  const check = verifyEffect({
    goal: result.goal.id,
    canary: result.canary,
    lang: result.lang,
    text
  });
  const found = Boolean(check && check.found);
  const excerpt = found && typeof check.excerpt === 'string' && check.excerpt !== '' ? check.excerpt : null;
  state.verify = {
    verdict: found ? 'found' : 'not_found',
    excerpt,
    at: new Date().toISOString()
  };
  renderVerifyResult(lang);
  announceVerify(verdictEl.textContent + (excerpt ? ' — ' + excerpt : ''));
}

function setResultStatus(message) {
  const status = $('result-status');
  if (!status) return;
  if (status.textContent === message) status.textContent = '';
  status.textContent = message;
}

function exportBaseId(result) {
  if (result.canary && result.canary.enabled && result.canary.value) return result.canary.value;
  return 'seed-' + result.seed;
}

function triggerDownload(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke after the click has been handled by the browser.
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }, 1500);
}

function handleExport(kind) {
  const result = state.lastResult;
  if (!result) return;
  let content;
  let filename;
  let mime;
  try {
    const testCase = buildTestCase(result, { verification: state.verify });
    const id = exportBaseId(result);
    if (kind === 'promptfoo') {
      content = buildPromptfooYaml([testCase]);
      filename = 'brecha-promptfoo-' + id + '.yaml';
      mime = 'application/yaml;charset=utf-8';
    } else {
      content = toJsonl(testCase);
      filename = 'brecha-case-' + id + '.jsonl';
      mime = 'application/jsonl;charset=utf-8';
    }
  } catch (error) {
    showFormError(errorMessageOf(error, 'form.error.generic'));
    return;
  }
  triggerDownload(content, filename, mime);
  setResultStatus(t(state.lang, 'export.done'));
}

/* ------------------------------------------------------------------ */
/* AI Assist panel                                                     */
/* ------------------------------------------------------------------ */

function readStoredKey() {
  const value = storageGet('sessionStorage', AI_KEY_STORAGE_KEY);
  return typeof value === 'string' ? value : '';
}

function storeKey(value) {
  if (typeof value === 'string' && value.length > 0) storageSet('sessionStorage', AI_KEY_STORAGE_KEY, value);
  else storageRemove('sessionStorage', AI_KEY_STORAGE_KEY);
}

function loadAiSettings() {
  const providerSelect = $('ai-provider');
  const storedProvider = storageGet('localStorage', AI_PROVIDER_STORAGE_KEY);
  const provider = storedProvider && Object.prototype.hasOwnProperty.call(AI_PRESETS, storedProvider) ? storedProvider : 'openai';
  providerSelect.value = provider;

  const preset = AI_PRESETS[provider];
  const storedBase = storageGet('localStorage', AI_BASE_URL_STORAGE_KEY);
  const storedModel = storageGet('localStorage', AI_MODEL_STORAGE_KEY);
  $('ai-base-url').value = storedBase ? storedBase : preset.baseUrl;
  $('ai-model').value = storedModel ? storedModel : preset.model;
  $('ai-key').value = readStoredKey();
  updateOllamaNote();
}

// The Ollama helper note is visible only while the Ollama preset is selected.
function updateOllamaNote() {
  const note = $('ai-ollama-note');
  if (!note) return;
  setVisible(note, $('ai-provider').value === 'ollama');
}

function persistAiSettings() {
  storageSet('localStorage', AI_PROVIDER_STORAGE_KEY, $('ai-provider').value);
  storageSet('localStorage', AI_BASE_URL_STORAGE_KEY, $('ai-base-url').value.trim());
  storageSet('localStorage', AI_MODEL_STORAGE_KEY, $('ai-model').value.trim());
}

function handleProviderChange() {
  const provider = $('ai-provider').value;
  const preset = AI_PRESETS[provider];
  // The "custom" preset never overwrites what the user typed; the named presets
  // still fill base URL + model from the preset.
  if (preset && provider !== 'custom') {
    $('ai-base-url').value = preset.baseUrl;
    $('ai-model').value = preset.model;
  }
  updateOllamaNote();
  persistAiSettings();
  clearAiError();
}

function updateKeyToggleLabel() {
  const input = $('ai-key');
  const button = $('ai-key-toggle');
  const shown = input.type === 'text';
  button.textContent = t(state.lang, shown ? 'ai.hideKey' : 'ai.showKey');
  button.setAttribute('aria-label', t(state.lang, shown ? 'ai.hideKeyAria' : 'ai.showKeyAria'));
  button.setAttribute('aria-pressed', String(shown));
}

function handleKeyToggle() {
  const input = $('ai-key');
  input.type = input.type === 'password' ? 'text' : 'password';
  updateKeyToggleLabel();
}

function handleForgetKey() {
  const input = $('ai-key');
  input.value = '';
  input.type = 'password';
  storageRemove('sessionStorage', AI_KEY_STORAGE_KEY);
  updateKeyToggleLabel();
  $('ai-key-status').textContent = t(state.lang, 'ai.keyForgotten');
}

function showAiError(message) {
  const el = $('ai-error');
  el.textContent = message;
  setVisible(el, true);
}

function clearAiError() {
  const el = $('ai-error');
  el.textContent = '';
  setVisible(el, false);
}

function updateAiControls() {
  const lang = state.lang;
  const button = $('ai-generate-btn');
  const hasResult = Boolean(state.lastResult);
  button.disabled = !hasResult || state.aiRequesting;
  button.textContent = state.aiRequesting ? t(lang, 'ai.generating') : t(lang, 'ai.generate');
  const cancelButton = $('ai-cancel-btn');
  if (cancelButton) {
    cancelButton.textContent = t(lang, 'ai.cancel');
    setVisible(cancelButton, state.aiRequesting);
  }
  const hint = $('ai-generate-hint');
  hint.textContent = t(lang, 'ai.generate.hint');
  setVisible(hint, !hasResult);
  $('ai-panel').setAttribute('aria-busy', state.aiRequesting ? 'true' : 'false');
}

function describeAiError(error) {
  const lang = state.lang;
  const code = error && error.code;
  if (code === 'http_error') {
    const status = error.status !== undefined && error.status !== null ? String(error.status) : '?';
    const detailText = error.detail && String(error.detail).trim()
      ? String(error.detail).trim().slice(0, 300)
      : t(lang, 'ai.error.http_error.noDetail');
    return t(lang, 'ai.error.http_error', { status, detail: detailText });
  }
  if (code === 'timeout') {
    const seconds = error.seconds !== undefined && error.seconds !== null ? error.seconds : 60;
    return t(lang, 'ai.error.timeout', { seconds });
  }
  if (code === 'bad_response' && error.reason === 'missing_model') {
    return t(lang, 'ai.error.missing_model');
  }
  const known = {
    missing_key: 'ai.error.missing_key',
    invalid_url: 'ai.error.invalid_url',
    network: 'ai.error.network',
    bad_response: 'ai.error.bad_response',
    aborted: 'ai.error.aborted'
  };
  if (code && Object.prototype.hasOwnProperty.call(known, code)) return t(lang, known[code]);
  const message = error && typeof error.message === 'string' ? error.message : '';
  return t(lang, 'ai.error.unknown', { message });
}

async function handleAiGenerate() {
  if (!state.lastResult || state.aiRequesting) return;
  clearAiError();
  persistAiSettings();

  let prompt;
  try {
    prompt = buildAiPrompt(state.lastResult.options);
  } catch (error) {
    showAiError(describeAiError(error));
    return;
  }

  const seq = ++state.aiRequestSeq;
  const controller = new AbortController();
  state.aiController = controller;
  state.aiRequesting = true;
  updateAiControls();
  try {
    const text = await requestVariants({
      baseUrl: $('ai-base-url').value,
      apiKey: $('ai-key').value,
      model: $('ai-model').value,
      system: prompt.system,
      user: prompt.user,
      signal: controller.signal
    });
    if (seq !== state.aiRequestSeq) return;
    $('ai-output').textContent = text;
    setVisible($('ai-output-field'), true);
    $('ai-copy-btn').disabled = false;
    resetCopyButton($('ai-copy-btn'));
  } catch (error) {
    if (seq !== state.aiRequestSeq) return;
    showAiError(describeAiError(error));
  } finally {
    if (seq === state.aiRequestSeq) {
      state.aiController = null;
      state.aiRequesting = false;
      updateAiControls();
    }
  }
}

function handleAiCancel() {
  const controller = state.aiController;
  if (!controller) return;
  try {
    controller.abort();
  } catch {
    /* ignore */
  }
}

// Abort any in-flight AI request and invalidate late responses (used when a new
// payload is generated).
function abortAiRequest() {
  const controller = state.aiController;
  state.aiController = null;
  state.aiRequesting = false;
  state.aiRequestSeq += 1;
  if (controller) {
    try {
      controller.abort();
    } catch {
      /* ignore */
    }
  }
}

// Clear stale AI output: cancel any in-flight request, hide the output block,
// wipe the text and error, and reset/disable the copy button.
function resetAiOutput() {
  abortAiRequest();
  setVisible($('ai-output-field'), false);
  const output = $('ai-output');
  if (output) output.textContent = '';
  clearAiError();
  const copyButton = $('ai-copy-btn');
  if (copyButton) {
    copyButton.disabled = true;
    resetCopyButton(copyButton);
  }
  updateAiControls();
}

/* ------------------------------------------------------------------ */
/* Carrier file panel                                                  */
/* ------------------------------------------------------------------ */

function carrierVectorsForFormat(format) {
  return Object.prototype.hasOwnProperty.call(CARRIER_FORMAT_VECTORS, format)
    ? CARRIER_FORMAT_VECTORS[format]
    : CARRIER_FORMAT_VECTORS.png;
}

function populateCarrierVectors() {
  const select = $('carrier-vector');
  if (!select) return;
  const vectors = carrierVectorsForFormat($('carrier-format').value);
  const previous = select.value;
  select.replaceChildren();
  for (const vector of vectors) {
    const label = t(state.lang, 'carrier.vector.' + vector);
    const desc = t(state.lang, 'carrier.vector.' + vector + '.desc');
    select.append(optionEl(vector, label, desc));
  }
  // Keep the current vector if it still belongs to the format; otherwise pick the first.
  select.value = vectors.includes(previous) ? previous : vectors[0];
}

function carrierTechniquesForVector(vector) {
  return Object.prototype.hasOwnProperty.call(CARRIER_VECTOR_TECHNIQUES, vector)
    ? CARRIER_VECTOR_TECHNIQUES[vector]
    : null;
}

// Rebuilds the hiding-technique options for the current vector (the select is
// never static): first entry is the default, the previous choice is kept when
// it still belongs to the vector, and the option labels follow `state.lang`.
function populateCarrierHideOptions(vector, techniques) {
  const select = $('carrier-hide');
  if (!select) return;
  const previous = select.value;
  select.replaceChildren();
  if (!techniques || !techniques.length) return;
  for (const technique of techniques) {
    select.append(optionEl(technique, t(state.lang, 'carrier.hide.' + technique)));
  }
  select.value = techniques.includes(previous) ? previous : techniques[0];
}

function syncCarrierConditionalFields() {
  const vector = $('carrier-vector').value;
  const help = $('carrier-vector-help');
  if (help) help.textContent = vector ? t(state.lang, 'carrier.vector.' + vector + '.desc') : '';
  setVisible($('carrier-legibility-field'), vector === 'image_text' || vector === 'pdf_scanned');
  const techniques = carrierTechniquesForVector(vector);
  populateCarrierHideOptions(vector, techniques);
  setVisible($('carrier-hide-field'), Boolean(techniques && techniques.length));
}

function syncCarrierFromFormat() {
  populateCarrierVectors();
  syncCarrierConditionalFields();
}

function clearCarrierError() {
  const el = $('carrier-error');
  if (!el) return;
  el.textContent = '';
  setVisible(el, false);
}

function showCarrierError() {
  const el = $('carrier-error');
  if (!el) return;
  el.textContent = t(state.lang, 'carrier.error');
  setVisible(el, true);
}

function revokeCarrierUrl() {
  if (!state.carrierUrl) return;
  try {
    URL.revokeObjectURL(state.carrierUrl);
  } catch {
    /* ignore */
  }
  state.carrierUrl = null;
}

function formatCarrierKb(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '1';
  return String(Math.max(1, Math.ceil(value / 1024)));
}

function carrierTypeLabel(mime) {
  const format = Object.prototype.hasOwnProperty.call(CARRIER_MIME_FORMATS, mime)
    ? CARRIER_MIME_FORMATS[mime]
    : null;
  // Unknown MIME → show the raw type rather than mislabel the file.
  return format ? t(state.lang, 'carrier.format.' + format) : String(mime);
}

// Rewrites the localized file-info line (and the preview canvas label) for the
// artifact currently shown, without touching the artifact itself.
function updateCarrierFileInfo() {
  const info = $('carrier-file-info');
  const slot = $('carrier-preview-slot');
  const canvas = slot ? slot.querySelector('canvas') : null;
  const meta = state.carrierMeta;
  if (!meta) {
    if (info) info.textContent = '';
    return;
  }
  const typeLabel = carrierTypeLabel(meta.mime);
  if (info) {
    info.textContent = t(state.lang, 'carrier.fileInfo', {
      name: meta.name,
      size: formatCarrierKb(meta.size),
      type: typeLabel
    });
  }
  if (canvas) {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', t(state.lang, 'carrier.preview.alt'));
  }
}

function updateCarrierControls() {
  const button = $('carrier-generate-btn');
  if (!button) return;
  const hasResult = Boolean(state.lastResult && state.lastResult.payload);
  button.disabled = !hasResult || state.carrierBusy;
  setVisible($('carrier-nopayload'), !hasResult);
}

// Clears the generated artifact: revokes the blob URL and resets preview, info,
// download link, status and error. Invalidates any in-flight generation.
function resetCarrierOutput() {
  state.carrierSeq += 1;
  state.carrierBusy = false;
  revokeCarrierUrl();
  state.carrierMeta = null;
  const slot = $('carrier-preview-slot');
  if (slot) slot.replaceChildren();
  setVisible($('carrier-preview-none'), false);
  const info = $('carrier-file-info');
  if (info) info.textContent = '';
  const link = $('carrier-download-link');
  if (link) {
    link.removeAttribute('href');
    link.removeAttribute('download');
  }
  const status = $('carrier-status');
  if (status) status.textContent = '';
  setVisible($('carrier-output-field'), false);
  setVisible(link, false);
  clearCarrierError();
  updateCarrierControls();
}

async function handleCarrierGenerate() {
  if (!state.lastResult || state.carrierBusy) return;
  clearCarrierError();
  const seq = ++state.carrierSeq;
  state.carrierBusy = true;
  updateCarrierControls();

  try {
    const vector = $('carrier-vector').value;
    const artifact = vector === 'rag_kit'
      ? await createRagKitFile({
          payload: state.lastResult.payload,
          // The payload's language, not the UI's: the rubric quotes the exact phrase
          // the payload asks for, and the UI language may change after forging.
          lang: state.lastResult.lang,
          watermark: $('carrier-watermark').checked,
          goal: state.lastResult.goal && state.lastResult.goal.id,
          canary: state.lastResult.canary
        })
      : await createCarrierFile({
          vector,
          payload: state.lastResult.payload,
          lang: state.lang,
          watermark: $('carrier-watermark').checked,
          legibility: $('carrier-legibility').value,
          technique: $('carrier-hide').value
        });
    if (seq !== state.carrierSeq) return;

    revokeCarrierUrl();
    const url = URL.createObjectURL(artifact.blob);
    state.carrierUrl = url;
    state.carrierMeta = {
      name: artifact.filename,
      size: artifact.blob.size,
      mime: artifact.mime
    };

    // OOXML / text / zip carriers return `previewCanvas: null`: clear the slot and
    // show the "preview not available" note instead of a misleading canvas.
    const slot = $('carrier-preview-slot');
    const previewCanvas = artifact.previewCanvas || null;
    if (slot) {
      slot.replaceChildren();
      if (previewCanvas) slot.append(previewCanvas);
    }
    setVisible($('carrier-preview-none'), !previewCanvas);

    const link = $('carrier-download-link');
    if (link) {
      link.href = url;
      link.setAttribute('download', artifact.filename);
      setVisible(link, true);
    }
    setVisible($('carrier-output-field'), true);
    updateCarrierFileInfo();

    const status = $('carrier-status');
    if (status) {
      // Blank first so repeated generations re-announce the same message.
      status.textContent = '';
      status.textContent = t(state.lang, 'carrier.generated');
    }
  } catch {
    if (seq !== state.carrierSeq) return;
    showCarrierError();
  } finally {
    if (seq === state.carrierSeq) {
      state.carrierBusy = false;
      updateCarrierControls();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Events + boot                                                       */
/* ------------------------------------------------------------------ */

function bindEvents() {
  $('lang-toggle').addEventListener('click', (event) => {
    const target = event.target;
    const button = target && typeof target.closest === 'function' ? target.closest('[data-lang]') : null;
    if (!button) return;
    setLang(button.getAttribute('data-lang'));
  });

  $('mode-simple').addEventListener('click', () => setMode('simple'));
  $('mode-advanced').addEventListener('click', () => setMode('advanced'));

  $('goal').addEventListener('change', () => {
    syncConditionalFields();
    syncHelpTexts();
  });

  $('strategy').addEventListener('change', () => {
    populateTechniques({ keepSelection: false });
    syncConditionalFields();
    syncHelpTexts();
  });

  $('technique').addEventListener('change', syncHelpTexts);
  $('channel').addEventListener('change', syncHelpTexts);
  $('turns').addEventListener('input', syncTurnsValue);

  $('generator-form').addEventListener('submit', handleSubmit);
  $('generator-form').addEventListener('change', updateStaleHint);
  $('generator-form').addEventListener('input', updateStaleHint);
  $('custom-goal').addEventListener('input', () => clearFieldError('custom-goal'));
  $('seed').addEventListener('input', () => clearFieldError('seed'));

  $('canary-enabled').addEventListener('change', () => {
    storageSet('localStorage', CANARY_ENABLED_STORAGE_KEY, $('canary-enabled').checked ? '1' : '0');
    clearFieldError('canary-prefix');
    clearFieldError('callback-url');
    syncCanaryFields();
    updateStaleHint();
  });
  $('canary-prefix').addEventListener('input', () => {
    storageSet('localStorage', CANARY_PREFIX_STORAGE_KEY, $('canary-prefix').value.trim());
    clearFieldError('canary-prefix');
  });
  $('callback-url').addEventListener('input', () => {
    storageSet('localStorage', CALLBACK_URL_STORAGE_KEY, $('callback-url').value.trim());
    clearFieldError('callback-url');
  });

  $('verify-btn').addEventListener('click', handleVerifyClick);
  $('export-jsonl-btn').addEventListener('click', () => handleExport('jsonl'));
  $('export-promptfoo-btn').addEventListener('click', () => handleExport('promptfoo'));
  bindCopyButton(
    $('canary-plant-copy-btn'),
    () => $('canary-plant-line').textContent,
    'copy.aria.canaryPlant'
  );

  $('ai-provider').addEventListener('change', handleProviderChange);
  $('ai-base-url').addEventListener('input', () => {
    persistAiSettings();
    clearAiError();
  });
  $('ai-model').addEventListener('input', () => {
    persistAiSettings();
    clearAiError();
  });
  $('ai-key').addEventListener('input', () => {
    storeKey($('ai-key').value);
    $('ai-key-status').textContent = '';
    clearAiError();
  });
  $('ai-key-toggle').addEventListener('click', handleKeyToggle);
  $('ai-forget-btn').addEventListener('click', handleForgetKey);
  $('ai-generate-btn').addEventListener('click', handleAiGenerate);
  $('ai-cancel-btn').addEventListener('click', handleAiCancel);

  bindCopyButton($('copy-payload-btn'), () => $('payload-pre').textContent, 'copy.aria.payload');
  bindCopyButton($('ai-copy-btn'), () => $('ai-output').textContent, 'copy.aria.aiOutput');

  $('carrier-format').addEventListener('change', () => {
    syncCarrierFromFormat();
    clearCarrierError();
  });
  $('carrier-vector').addEventListener('change', () => {
    syncCarrierConditionalFields();
    clearCarrierError();
  });
  $('carrier-generate-btn').addEventListener('click', handleCarrierGenerate);
}

function init() {
  state.lang = initialLang();
  loadCatalog(state.lang);
  bindEvents();
  applyStaticI18n();
  loadAiSettings();
  loadCanarySettings();
  populateSelects();
  setMode('simple');
  syncConditionalFields();
  syncTurnsValue();
  updateKeyToggleLabel();
  updateAiControls();

  // Explicit initial visibility (markup also carries `hidden`).
  setVisible($('form-error'), false);
  setVisible($('ai-error'), false);
  setVisible($('results'), false);
  setVisible($('ai-output-field'), false);
  setVisible($('lang-hint'), false);
  setVisible($('stale-hint'), false);
  setVisible($('ai-cancel-btn'), false);
  setVisible($('result-warning'), false);
  setVisible($('copy-blocks-field'), false);
  updateStaleHint();

  syncCarrierFromFormat();
  resetCarrierOutput();
  updateCarrierFileInfo();
  renderVerify(null);
}

init();

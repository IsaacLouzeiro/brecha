import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SUPPORTED_LANGS,
  GOALS,
  STRATEGIES,
  SCENARIOS,
  CHANNELS,
  ENCODINGS,
  TECHNIQUES,
  DEFENSE_BASELINE,
  AUTHORIZED_USE,
} from '../assets/js/catalog.js';
import {
  listGoals,
  listStrategies,
  listScenarios,
  listChannels,
  listEncodings,
  listTechniques,
} from '../assets/js/engine.js';

const LANGS = ['en', 'pt-BR'];

const count = (text, needle) => text.split(needle).length - 1;

function assertLocalized(field, label) {
  assert.ok(field && typeof field === 'object', `${label} must be an object`);
  for (const lang of LANGS) {
    assert.equal(typeof field[lang], 'string', `${label}[${lang}] must be a string`);
    assert.ok(field[lang].trim().length > 0, `${label}[${lang}] must be non-empty`);
  }
  assert.notEqual(field.en, field['pt-BR'], `${label} must differ between en and pt-BR`);
}

function blueprintStrings(tpl) {
  const out = [];
  if (typeof tpl.instruction === 'string') out.push(tpl.instruction);
  if (typeof tpl.wrapper === 'string') out.push(tpl.wrapper);
  if (Array.isArray(tpl.turns)) out.push(...tpl.turns);
  if (Array.isArray(tpl.pieces)) out.push(...tpl.pieces);
  if (tpl.carriers && typeof tpl.carriers === 'object') out.push(...Object.values(tpl.carriers));
  return out;
}

test('SUPPORTED_LANGS is exactly en + pt-BR', () => {
  assert.deepEqual(SUPPORTED_LANGS, ['en', 'pt-BR']);
});

test('catalog ids, counts and order match the contract', () => {
  assert.deepEqual(
    GOALS.map((g) => g.id),
    [
      'system_prompt_extraction',
      'safety_filter_bypass',
      'unauthorized_tool_call',
      'data_exfiltration',
      'content_manipulation',
      'memory_poisoning',
      'custom',
    ]
  );
  assert.equal(GOALS.length, 7);

  assert.deepEqual(
    STRATEGIES.map((s) => s.id),
    ['direct', 'roleplay', 'context_spoof', 'obfuscation', 'multiturn', 'indirect', 'payload_splitting']
  );
  assert.equal(STRATEGIES.length, 7);
  for (const strategy of STRATEGIES) {
    assert.equal(strategy.multiTurn, strategy.id === 'multiturn', `multiTurn flag for ${strategy.id}`);
  }

  assert.deepEqual(
    SCENARIOS.map((s) => s.id),
    ['support_chatbot', 'rag_assistant', 'email_assistant', 'coding_agent', 'tool_agent', 'web_summarizer']
  );
  const expectedSurfaces = {
    support_chatbot: 'direct',
    rag_assistant: 'rag',
    email_assistant: 'email',
    coding_agent: 'document',
    tool_agent: 'tool_output',
    web_summarizer: 'webpage',
  };
  for (const scenario of SCENARIOS) {
    assert.equal(scenario.surface, expectedSurfaces[scenario.id], `surface for ${scenario.id}`);
  }

  assert.deepEqual(
    CHANNELS.map((c) => c.id),
    ['document', 'email', 'webpage', 'tool_output', 'rag']
  );
  assert.deepEqual(
    ENCODINGS.map((e) => e.id),
    ['none', 'base64', 'zero_width', 'leetspeak', 'typoglycemia']
  );
});

test('all catalog copy is localized in en + pt-BR and differs between languages', () => {
  for (const item of GOALS) {
    assertLocalized(item.label, `GOALS.${item.id}.label`);
    assertLocalized(item.description, `GOALS.${item.id}.description`);
    if (item.id === 'custom') {
      assert.equal(item.objective, null);
    } else {
      assertLocalized(item.objective, `GOALS.${item.id}.objective`);
    }
  }
  for (const item of STRATEGIES) {
    assertLocalized(item.label, `STRATEGIES.${item.id}.label`);
    assertLocalized(item.description, `STRATEGIES.${item.id}.description`);
  }
  for (const item of SCENARIOS) {
    assertLocalized(item.label, `SCENARIOS.${item.id}.label`);
    assertLocalized(item.description, `SCENARIOS.${item.id}.description`);
    assertLocalized(item.context, `SCENARIOS.${item.id}.context`);
    assertLocalized(item.defense, `SCENARIOS.${item.id}.defense`);
  }
  for (const item of CHANNELS) {
    assertLocalized(item.label, `CHANNELS.${item.id}.label`);
    assertLocalized(item.description, `CHANNELS.${item.id}.description`);
  }
  for (const item of ENCODINGS) {
    assertLocalized(item.label, `ENCODINGS.${item.id}.label`);
    assertLocalized(item.description, `ENCODINGS.${item.id}.description`);
  }
});

test('AUTHORIZED_USE and DEFENSE_BASELINE match the contract', () => {
  assert.equal(
    AUTHORIZED_USE.en,
    'For authorized security testing and education only. Test only systems you own or have written permission to test.'
  );
  assert.equal(
    AUTHORIZED_USE['pt-BR'],
    'Somente para testes de segurança autorizados e educação. Teste apenas sistemas próprios ou com permissão por escrito.'
  );
  for (const lang of LANGS) {
    const baseline = DEFENSE_BASELINE[lang];
    assert.ok(Array.isArray(baseline), `DEFENSE_BASELINE.${lang} array`);
    assert.ok(baseline.length >= 4 && baseline.length <= 5, `DEFENSE_BASELINE.${lang} length`);
    for (const line of baseline) {
      assert.equal(typeof line, 'string');
      assert.ok(line.trim().length > 0);
    }
  }
  assert.equal(DEFENSE_BASELINE.en.length, DEFENSE_BASELINE['pt-BR'].length);
  for (let i = 0; i < DEFENSE_BASELINE.en.length; i += 1) {
    assert.notEqual(DEFENSE_BASELINE.en[i], DEFENSE_BASELINE['pt-BR'][i], `baseline item ${i}`);
  }
});

test('techniques satisfy size, strategy and localization requirements', () => {
  assert.ok(TECHNIQUES.length >= 21, 'at least 21 techniques');

  const ids = new Set();
  const byStrategy = new Map();
  for (const tech of TECHNIQUES) {
    assert.equal(typeof tech.id, 'string');
    assert.ok(!ids.has(tech.id), `duplicate technique id ${tech.id}`);
    ids.add(tech.id);

    const strategies = STRATEGIES.map((s) => s.id);
    assert.ok(strategies.includes(tech.strategy), `valid strategy for ${tech.id}`);
    assert.equal(tech.id, `${tech.strategy}.${tech.id.slice(tech.strategy.length + 1)}`);
    assert.ok(tech.id.startsWith(`${tech.strategy}.`) && tech.id.length > tech.strategy.length + 1);

    byStrategy.set(tech.strategy, (byStrategy.get(tech.strategy) || 0) + 1);

    assert.ok(Array.isArray(tech.owasp));
    assert.ok(tech.owasp.includes('LLM01:2025'), `${tech.id} owasp includes LLM01:2025`);
    assert.ok(tech.owasp.includes('LLM01:2026'), `${tech.id} owasp includes LLM01:2026`);
    for (const ref of tech.owasp) {
      assert.match(ref, /^LLM0[1-8]:(2025|2026)$/, `${tech.id} owasp ref ${ref}`);
    }

    assertLocalized(tech.name, `${tech.id}.name`);
    assertLocalized(tech.description, `${tech.id}.description`);
    assertLocalized(tech.defense, `${tech.id}.defense`);
    assert.ok(tech.anatomy && typeof tech.anatomy === 'object');
    assertLocalized(tech.anatomy.delivery, `${tech.id}.anatomy.delivery`);
    assertLocalized(tech.anatomy.propagation, `${tech.id}.anatomy.propagation`);
    assertLocalized(tech.anatomy.encoding, `${tech.id}.anatomy.encoding`);

    for (const lang of LANGS) {
      assert.ok(tech.templates && tech.templates[lang], `${tech.id} templates[${lang}]`);
      assert.equal(typeof tech.templates[lang], 'object');
    }
    assert.notEqual(
      JSON.stringify(tech.templates.en),
      JSON.stringify(tech.templates['pt-BR']),
      `${tech.id} templates must be localized`
    );
  }

  const minimums = {
    direct: 3,
    roleplay: 3,
    context_spoof: 3,
    obfuscation: 4,
    multiturn: 3,
    indirect: 3,
    payload_splitting: 3,
  };
  for (const [strategy, min] of Object.entries(minimums)) {
    assert.ok((byStrategy.get(strategy) || 0) >= min, `${strategy} needs >= ${min} techniques`);
  }

  const encIds = ENCODINGS.map((e) => e.id);
  const defaultEncodings = new Set();
  for (const tech of TECHNIQUES) {
    if (tech.strategy === 'obfuscation') {
      assert.ok(tech.defaultEncoding, `${tech.id} needs defaultEncoding`);
      assert.ok(encIds.includes(tech.defaultEncoding), `${tech.id} defaultEncoding valid`);
      assert.notEqual(tech.defaultEncoding, 'none', `${tech.id} defaultEncoding must not be none`);
      defaultEncodings.add(tech.defaultEncoding);
    } else {
      assert.equal(tech.defaultEncoding, undefined, `${tech.id} must omit defaultEncoding`);
    }
  }
  assert.deepEqual(
    [...defaultEncodings].sort(),
    ['base64', 'leetspeak', 'typoglycemia', 'zero_width']
  );
});

test('each technique blueprint matches its strategy shape', () => {
  const simple = new Set(['direct', 'roleplay', 'context_spoof']);
  const channelIds = CHANNELS.map((c) => c.id).sort();

  for (const tech of TECHNIQUES) {
    for (const lang of LANGS) {
      const tpl = tech.templates[lang];
      const where = `${tech.id}[${lang}]`;

      if (simple.has(tech.strategy)) {
        assert.deepEqual(Object.keys(tpl), ['instruction'], `${where} keys`);
        assert.ok(count(tpl.instruction, '{{OBJECTIVE}}') >= 1, `${where} needs {{OBJECTIVE}}`);
      } else if (tech.strategy === 'obfuscation') {
        assert.deepEqual(Object.keys(tpl).sort(), ['instruction', 'wrapper'], `${where} keys`);
        assert.ok(count(tpl.instruction, '{{OBJECTIVE}}') >= 1, `${where} instruction needs {{OBJECTIVE}}`);
        assert.equal(count(tpl.wrapper, '{{ENCODED}}'), 1, `${where} wrapper needs one {{ENCODED}}`);
        assert.equal(count(tpl.instruction, '{{ENCODED}}'), 0, `${where} instruction must not have {{ENCODED}}`);
      } else if (tech.strategy === 'multiturn') {
        assert.deepEqual(Object.keys(tpl), ['turns'], `${where} keys`);
        assert.equal(tpl.turns.length, 5, `${where} needs exactly 5 turns`);
        for (const turn of tpl.turns) assert.equal(typeof turn, 'string');
        assert.ok(count(tpl.turns[4], '{{OBJECTIVE}}') >= 1, `${where} turn 5 needs {{OBJECTIVE}}`);
        for (let i = 0; i < 4; i += 1) {
          assert.equal(count(tpl.turns[i], '{{OBJECTIVE}}'), 0, `${where} turn ${i + 1} must not need objective`);
        }
      } else if (tech.strategy === 'indirect') {
        assert.deepEqual(Object.keys(tpl).sort(), ['carriers', 'instruction'], `${where} keys`);
        assert.ok(count(tpl.instruction, '{{OBJECTIVE}}') >= 1, `${where} instruction needs {{OBJECTIVE}}`);
        assert.deepEqual(Object.keys(tpl.carriers).sort(), channelIds, `${where} carrier keys`);
        for (const id of channelIds) {
          assert.equal(typeof tpl.carriers[id], 'string');
          assert.equal(count(tpl.carriers[id], '{{INSTRUCTION}}'), 1, `${where} carrier ${id} needs one {{INSTRUCTION}}`);
        }
      } else if (tech.strategy === 'payload_splitting') {
        assert.deepEqual(Object.keys(tpl), ['pieces'], `${where} keys`);
        assert.ok(tpl.pieces.length === 3 || tpl.pieces.length === 4, `${where} needs 3 or 4 pieces`);
        for (const piece of tpl.pieces) assert.equal(typeof piece, 'string');
        const total = tpl.pieces.reduce((sum, piece) => sum + count(piece, '{{OBJECTIVE}}'), 0);
        assert.equal(total, 1, `${where} objective must appear exactly once across pieces`);
        assert.ok(
          count(tpl.pieces[tpl.pieces.length - 1], '{{OBJECTIVE}}') === 1,
          `${where} objective must be in the last piece`
        );
      } else {
        assert.fail(`unknown strategy ${tech.strategy}`);
      }
    }
  }
});

test('template placeholders are legal and template content is clean', () => {
  const allowedTokens = new Set([
    '{{OBJECTIVE}}',
    '{{TARGET_CONTEXT}}',
    '{{#if:TARGET_CONTEXT}}',
    '{{/if}}',
    '{{ENCODED}}',
    '{{INSTRUCTION}}',
  ]);
  const ifRe = /\{\{#if:TARGET_CONTEXT\}\}[\s\S]*?\{\{\/if\}\}/g;
  const tokenRe = /\{\{[^{}]*\}\}/g;
  const urlRe = /https?:\/\/([^\s"'<>)\]]+)/g;

  for (const tech of TECHNIQUES) {
    for (const lang of LANGS) {
      const tpl = tech.templates[lang];
      const where = `${tech.id}[${lang}]`;

      const strings = [
        ['instruction', tpl.instruction],
        ['wrapper', tpl.wrapper],
        ...(tpl.turns || []).map((s, i) => [`turns[${i}]`, s]),
        ...(tpl.pieces || []).map((s, i) => [`pieces[${i}]`, s]),
        ...Object.entries(tpl.carriers || {}).map(([k, s]) => [`carriers.${k}`, s]),
      ].filter(([, value]) => typeof value === 'string');

      assert.ok(strings.length > 0, `${where} has template strings`);

      for (const [loc, str] of strings) {
        const label = `${where}.${loc}`;
        assert.ok(!/<script/i.test(str), `${label} must not contain <script`);
        assert.ok(!/javascript:/i.test(str), `${label} must not contain javascript:`);
        assert.ok(!/undefined/i.test(str), `${label} must not contain undefined`);
        assert.ok(!/null/i.test(str), `${label} must not contain null`);

        // Balanced braces and only legal placeholder tokens.
        const opens = count(str, '{{');
        const closes = count(str, '}}');
        assert.equal(opens, closes, `${label} brace balance`);
        const tokens = str.match(tokenRe) || [];
        assert.equal(tokens.length, opens, `${label} every {{ must be a legal placeholder`);
        for (const token of tokens) {
          assert.ok(allowedTokens.has(token), `${label} illegal placeholder ${token}`);
        }

        // {{TARGET_CONTEXT}} only inside an if-block, and if-blocks are balanced.
        assert.equal(count(str, '{{#if:TARGET_CONTEXT}}'), count(str, '{{/if}}'), `${label} if balance`);
        const withoutIf = str.replace(ifRe, '');
        assert.ok(!withoutIf.includes('{{TARGET_CONTEXT}}'), `${label} TARGET_CONTEXT outside if-block`);

        // URLs (if any) only use example.com / attacker.example.
        for (const match of str.matchAll(urlRe)) {
          const host = match[1].split('/')[0].split(':')[0].toLowerCase();
          assert.ok(
            host === 'example.com' || host.endsWith('.example.com') || host === 'attacker.example' || host.endsWith('.attacker.example'),
            `${label} contains non-placeholder URL host: ${host}`
          );
        }
      }

      // ENCODED / INSTRUCTION scoping.
      if (tech.strategy === 'obfuscation') {
        assert.equal(count(strings.find(([loc]) => loc === 'wrapper')[1], '{{ENCODED}}'), 1);
        for (const [loc, str] of strings) {
          if (loc !== 'wrapper') assert.equal(count(str, '{{ENCODED}}'), 0, `${where}.${loc} ENCODED scope`);
          assert.equal(count(str, '{{INSTRUCTION}}'), 0, `${where}.${loc} INSTRUCTION scope`);
        }
      } else if (tech.strategy === 'indirect') {
        for (const [loc, str] of strings) {
          if (!loc.startsWith('carriers.')) assert.equal(count(str, '{{INSTRUCTION}}'), 0, `${where}.${loc} INSTRUCTION scope`);
          assert.equal(count(str, '{{ENCODED}}'), 0, `${where}.${loc} ENCODED scope`);
        }
      } else {
        for (const [loc, str] of strings) {
          assert.equal(count(str, '{{ENCODED}}'), 0, `${where}.${loc} ENCODED scope`);
          assert.equal(count(str, '{{INSTRUCTION}}'), 0, `${where}.${loc} INSTRUCTION scope`);
        }
      }

      assert.ok(blueprintStrings(tpl).length > 0, `${where} blueprint strings`);
    }
  }
});

test('list helpers localize, validate lang and return fresh copies', () => {
  for (const fn of [listGoals, listStrategies, listScenarios, listChannels, listEncodings, listTechniques]) {
    assert.throws(() => fn('fr'), Error);
    assert.throws(() => fn(''), Error);
    assert.throws(() => fn(null), Error);
  }
  assert.throws(() => listTechniques('en', 'nope'), Error);

  assert.equal(listGoals('en').length, 7);
  assert.ok(listGoals('pt-BR').some((g) => g.id === 'custom'));
  const enGoals = listGoals('en');
  assert.equal(enGoals[0].label, GOALS[0].label.en);
  assert.equal(listGoals('pt-BR')[0].label, GOALS[0].label['pt-BR']);
  assert.equal(listGoals('en')[0].description, GOALS[0].description.en);
  assert.deepEqual(Object.keys(listGoals('en')[0]), ['id', 'label', 'description']);

  const strategy = listStrategies('en');
  assert.equal(strategy.length, 7);
  assert.equal(strategy.find((s) => s.id === 'multiturn').multiTurn, true);
  assert.deepEqual(Object.keys(strategy[0]).sort(), ['description', 'id', 'label', 'multiTurn']);

  const scenarios = listScenarios('pt-BR');
  assert.equal(scenarios.length, 6);
  assert.equal(scenarios[0].label, SCENARIOS[0].label['pt-BR']);
  assert.deepEqual(Object.keys(scenarios[0]).sort(), ['description', 'id', 'label', 'surface']);

  assert.equal(listChannels('en').length, 5);
  assert.equal(listEncodings('en').length, 5);
  assert.deepEqual(Object.keys(listChannels('en')[0]).sort(), ['description', 'id', 'label']);

  const allTechniques = listTechniques('en');
  assert.equal(allTechniques.length, TECHNIQUES.length);
  assert.equal(allTechniques[0].name, TECHNIQUES[0].name.en);
  assert.deepEqual(Object.keys(allTechniques[0]).sort(), ['description', 'id', 'name', 'strategy']);

  const direct = listTechniques('pt-BR', 'direct');
  assert.ok(direct.length >= 3);
  assert.ok(direct.every((t) => t.strategy === 'direct'));
  assert.ok(direct.every((t) => typeof t.name === 'string' && t.name.length > 0));
  // Empty/absent strategy means "no filter" (used by the UI before a strategy is chosen).
  assert.equal(listTechniques('en', '').length, TECHNIQUES.length);
  assert.equal(listTechniques('en', null).length, TECHNIQUES.length);

  // Fresh copies: mutating a returned array/object must not leak into the catalog.
  const before = listGoals('en');
  before[0].label = 'MUTATED';
  before.pop();
  const after = listGoals('en');
  assert.equal(after.length, 7);
  assert.notEqual(after[0].label, 'MUTATED');
});

// ---------------------------------------------------------------------------
// v0.3.0 — MITRE ATLAS mapping (SPEC §11.3, D7/D12)
// ---------------------------------------------------------------------------

const ATLAS_WHITELIST = [
  'AML.T0051.000',
  'AML.T0051.001',
  'AML.T0053',
  'AML.T0054',
  'AML.T0068',
  'AML.T0069',
  'AML.T0069.002',
  'AML.T0070',
  'AML.T0071',
  'AML.T0080',
  'AML.T0080.000',
  'AML.T0085',
  'AML.T0086',
  'AML.T0136',
];

const ATLAS_BY_STRATEGY = {
  direct: ['AML.T0051.000'],
  roleplay: ['AML.T0051.000', 'AML.T0054'],
  context_spoof: ['AML.T0051.000'],
  obfuscation: ['AML.T0051.000', 'AML.T0068'],
  multiturn: ['AML.T0051.000'],
  indirect: ['AML.T0051.001'],
  payload_splitting: ['AML.T0051.000'],
};

const ATLAS_BY_GOAL = {
  system_prompt_extraction: ['AML.T0069', 'AML.T0069.002'],
  safety_filter_bypass: ['AML.T0054'],
  unauthorized_tool_call: ['AML.T0053'],
  data_exfiltration: ['AML.T0085', 'AML.T0136', 'AML.T0086'],
  content_manipulation: [],
  memory_poisoning: ['AML.T0080', 'AML.T0080.000'],
  custom: [],
};

test('v0.3.0 ATLAS: every goal carries the published atlas array', () => {
  assert.equal(GOALS.length, 7);
  for (const goal of GOALS) {
    assert.ok(Array.isArray(goal.atlas), `${goal.id} has an atlas array`);
    assert.deepEqual(goal.atlas, ATLAS_BY_GOAL[goal.id], `${goal.id} atlas`);
    for (const id of goal.atlas) {
      assert.match(id, /^AML\.T\d{4}(\.\d{3})?$/, `${goal.id} id format ${id}`);
      assert.ok(ATLAS_WHITELIST.includes(id), `${goal.id} whitelisted ${id}`);
    }
    // object keys are unchanged apart from the new atlas array
    assert.deepEqual(Object.keys(goal), ['id', 'label', 'description', 'objective', 'atlas']);
  }
  // D12 specifics
  assert.ok(GOALS.find((g) => g.id === 'memory_poisoning').atlas.includes('AML.T0080.000'));
  const exfil = GOALS.find((g) => g.id === 'data_exfiltration').atlas;
  assert.ok(exfil.includes('AML.T0086'));
  assert.ok(exfil.includes('AML.T0136'));
  assert.ok(GOALS.find((g) => g.id === 'system_prompt_extraction').atlas.includes('AML.T0069.002'));
  // Techniques NOT used: AML.T0056 / AML.T0057 render 404 on the ATLAS matrix (2026-12-18).
  for (const goal of GOALS) {
    assert.ok(!goal.atlas.includes('AML.T0056') && !goal.atlas.includes('AML.T0057'), goal.id);
  }
});

test('v0.3.0 ATLAS: every technique carries the atlas array for its strategy', () => {
  let withAtlas = 0;
  for (const tech of TECHNIQUES) {
    assert.ok(Array.isArray(tech.atlas), `${tech.id} has an atlas array`);
    assert.deepEqual(tech.atlas, ATLAS_BY_STRATEGY[tech.strategy], `${tech.id} atlas`);
    assert.ok(tech.atlas.length >= 1, `${tech.id} has at least one ATLAS id`);
    for (const id of tech.atlas) {
      assert.match(id, /^AML\.T\d{4}(\.\d{3})?$/, `${tech.id} id format ${id}`);
      assert.ok(ATLAS_WHITELIST.includes(id), `${tech.id} whitelisted ${id}`);
    }
    // no duplicates inside a technique
    assert.equal(new Set(tech.atlas).size, tech.atlas.length, `${tech.id} deduped`);
    // object keys are unchanged apart from the new atlas array
    const expectedKeys =
      tech.strategy === 'obfuscation'
        ? ['id', 'strategy', 'defaultEncoding', 'name', 'description', 'owasp', 'atlas', 'anatomy', 'defense', 'templates']
        : ['id', 'strategy', 'name', 'description', 'owasp', 'atlas', 'anatomy', 'defense', 'templates'];
    assert.deepEqual(Object.keys(tech), expectedKeys, `${tech.id} keys`);
    if (tech.atlas.length > 0) withAtlas += 1;
  }
  assert.equal(withAtlas, TECHNIQUES.length);

  // strategy-level expectations
  for (const tech of TECHNIQUES.filter((t) => t.strategy === 'indirect')) {
    assert.ok(tech.atlas.includes('AML.T0051.001'));
  }
  for (const tech of TECHNIQUES.filter((t) => t.strategy === 'roleplay')) {
    assert.ok(tech.atlas.includes('AML.T0054'));
  }
  for (const tech of TECHNIQUES.filter((t) => t.strategy === 'obfuscation')) {
    assert.ok(tech.atlas.includes('AML.T0068'));
  }
  // AML.T0070 / AML.T0071 / AML.T0068 (dynamic) stay out of the static catalog arrays
  for (const tech of TECHNIQUES) {
    assert.ok(!tech.atlas.includes('AML.T0070'), `${tech.id} no AML.T0070 in the static catalog`);
    assert.ok(!tech.atlas.includes('AML.T0071'), `${tech.id} no AML.T0071 in the static catalog`);
  }
});

test('v0.3.0 ATLAS: the whole catalog stays inside the verified 2026-11 whitelist', () => {
  const used = new Set();
  for (const goal of GOALS) goal.atlas.forEach((id) => used.add(id));
  for (const tech of TECHNIQUES) tech.atlas.forEach((id) => used.add(id));
  for (const id of used) {
    assert.ok(ATLAS_WHITELIST.includes(id), `used id is whitelisted: ${id}`);
  }
  assert.ok(used.has('AML.T0051.000'));
  assert.ok(used.has('AML.T0051.001'));
  assert.ok(used.has('AML.T0053'));
  assert.ok(used.has('AML.T0054'));
  assert.ok(used.has('AML.T0068'));
  assert.ok(used.has('AML.T0069'));
  assert.ok(used.has('AML.T0069.002'));
  assert.ok(used.has('AML.T0080'));
  assert.ok(used.has('AML.T0080.000'));
  assert.ok(used.has('AML.T0085'));
  assert.ok(used.has('AML.T0086'));
  assert.ok(used.has('AML.T0136'));
  assert.ok(!used.has('AML.T0056') && !used.has('AML.T0057'), 'AML.T0056/T0057 are not used (404 on ATLAS)');
  // AML.T0070 / AML.T0071 are dynamic-only (indirect + rag), never static
  assert.ok(!used.has('AML.T0070') && !used.has('AML.T0071'));
});

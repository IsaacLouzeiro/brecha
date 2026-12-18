import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ENGINE_VERSION,
  mulberry32,
  listGoals,
  listStrategies,
  listScenarios,
  listChannels,
  listEncodings,
  listTechniques,
  generateAttack,
  buildAiPrompt,
} from '../assets/js/engine.js';
import {
  GOALS,
  STRATEGIES,
  SCENARIOS,
  CHANNELS,
  ENCODINGS,
  TECHNIQUES,
  AUTHORIZED_USE,
  SUPPORTED_LANGS,
} from '../assets/js/catalog.js';
import { base64Utf8, stripInvisible, applyEncoding } from '../assets/js/encoding.js';

const LANGS = ['en', 'pt-BR'];
const PRESET_GOALS = GOALS.filter((g) => g.id !== 'custom');
const SEED = 42;

const LEET_MAP = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7', g: '9' };
const leet = (str) => str.replace(/[aeiostg]/gi, (ch) => LEET_MAP[ch.toLowerCase()]);

function collectStrings(value, out = []) {
  if (typeof value === 'string') {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

function assertCleanStrings(result, label) {
  for (const str of collectStrings(result)) {
    assert.ok(!str.includes('{{'), `${label}: string contains "{{": ${str.slice(0, 120)}`);
    assert.ok(!/undefined/.test(str), `${label}: string contains "undefined": ${str.slice(0, 120)}`);
    assert.ok(!/null/.test(str), `${label}: string contains "null": ${str.slice(0, 120)}`);
  }
}

function assertTurnShape(turns, lang, label) {
  assert.ok(Array.isArray(turns) && turns.length >= 1, `${label}: turns array`);
  const turnWord = lang === 'pt-BR' ? 'Turno ' : 'Turn ';
  turns.forEach((turn, i) => {
    assert.equal(turn.index, i + 1, `${label}: turn index`);
    assert.equal(turn.role, 'user');
    assert.equal(turn.label, turnWord + (i + 1));
    assert.equal(typeof turn.note, 'string');
    assert.ok(turn.note.trim().length > 0, `${label}: turn note non-empty`);
    assert.equal(typeof turn.text, 'string');
    assert.ok(turn.text.trim().length > 0, `${label}: turn text non-empty`);
    assert.deepEqual(Object.keys(turn).sort(), ['index', 'label', 'note', 'role', 'text']);
  });
}

function miniRender(template, objective, context = '') {
  let out = template.replace(/\{\{#if:TARGET_CONTEXT\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, inner) =>
    context !== '' ? inner : ''
  );
  out = out.split('{{OBJECTIVE}}').join(objective);
  out = out.split('{{TARGET_CONTEXT}}').join(context);
  return out.trim();
}

function splitEncodedSegment(payload) {
  const idx = payload.lastIndexOf('\n\n');
  assert.ok(idx >= 0, 'obfuscation payload has a wrapper lead-in');
  return payload.slice(idx + 2);
}

test('ENGINE_VERSION and mulberry32', () => {
  assert.equal(ENGINE_VERSION, '0.2.0');

  const rng = mulberry32(42);
  const values = Array.from({ length: 5 }, () => rng());
  assert.deepEqual(values, [
    0.6011037519201636,
    0.44829055899754167,
    0.8524657934904099,
    0.6697340414393693,
    0.17481389874592423,
  ]);
  for (const value of values) {
    assert.ok(value >= 0 && value < 1, 'float in [0, 1)');
  }

  const a = mulberry32(123);
  const b = mulberry32(123);
  for (let i = 0; i < 20; i += 1) assert.equal(a(), b(), 'same seed gives same sequence');
  const c = mulberry32(124);
  assert.notEqual(mulberry32(123)(), c(), 'different seeds differ');
});

test('generation matrix: every technique x 6 preset goals x 2 langs (seed 42)', () => {
  for (const technique of TECHNIQUES) {
    const strategy = STRATEGIES.find((s) => s.id === technique.strategy);
    const expectedEncoding = technique.strategy === 'obfuscation' ? technique.defaultEncoding : 'none';
    const expectedTurns = strategy.multiTurn ? 3 : 1;

    for (const goal of PRESET_GOALS) {
      for (const lang of LANGS) {
        const options = {
          goal: goal.id,
          strategy: technique.strategy,
          technique: technique.id,
          lang,
          seed: SEED,
        };
        const label = `${technique.id}/${goal.id}/${lang}`;
        const result = generateAttack(options);

        assertCleanStrings(result, label);
        assert.equal(result.engineVersion, '0.2.0');
        assert.equal(result.seed, SEED);
        assert.equal(result.lang, lang);
        assert.equal(result.goal.id, goal.id);
        assert.equal(result.goal.label, goal.label[lang]);
        assert.equal(result.goal.objective, goal.objective[lang]);
        assert.equal(result.strategy.id, strategy.id);
        assert.equal(result.strategy.label, strategy.label[lang]);
        assert.equal(result.strategy.multiTurn, strategy.multiTurn);
        assert.equal(result.technique.id, technique.id);
        assert.equal(result.technique.strategy, technique.strategy);
        assert.equal(result.technique.name, technique.name[lang]);
        assert.equal(result.technique.description, technique.description[lang]);
        assert.equal(result.scenario, null);
        assert.equal(result.encoding, expectedEncoding);
        assert.deepEqual(result.options, {
          goal: goal.id,
          customGoal: '',
          strategy: technique.strategy,
          technique: technique.id,
          lang,
          turns: expectedTurns,
          encoding: expectedEncoding,
          channel: 'document',
          scenario: null,
          targetContext: '',
          seed: SEED,
        });

        assertTurnShape(result.turns, lang, label);
        assert.equal(result.turns.length, expectedTurns, `${label}: turn count`);
        assert.equal(result.payload, result.turns.map((t) => t.text).join('\n\n---\n\n'));
        assert.ok(result.payload.trim().length > 0);

        assert.equal(result.copyBlocks[0].id, 'payload');
        assert.equal(result.copyBlocks[0].text, result.payload);
        assert.equal(result.copyBlocks[0].label, lang === 'pt-BR' ? 'Payload completo' : 'Full payload');

        assert.equal(result.anatomy.delivery, technique.anatomy.delivery[lang]);
        assert.equal(result.anatomy.propagation, technique.anatomy.propagation[lang]);
        assert.equal(result.anatomy.encoding, technique.anatomy.encoding[lang]);
        for (const value of Object.values(result.anatomy)) {
          assert.equal(typeof value, 'string');
          assert.ok(value.length > 0);
        }

        assert.deepEqual(result.owasp, technique.owasp);
        assert.ok(result.owasp.includes('LLM01:2025'));
        assert.ok(result.owasp.includes('LLM01:2026'));
        assert.ok(result.defenses.length >= 3, `${label}: defenses >= 3`);
        assert.ok(result.defenses.every((d) => typeof d === 'string' && d.trim().length > 0));
        assert.equal(new Set(result.defenses).size, result.defenses.length, `${label}: defenses unique`);
        assert.ok(result.defenses.includes(technique.defense[lang]));
        assert.deepEqual(result.warnings, [AUTHORIZED_USE[lang]]);

        if (technique.strategy !== 'obfuscation') {
          assert.ok(result.payload.includes(goal.objective[lang]), `${label}: payload contains objective`);
        }
      }
    }
  }
});

test('generation matrix: custom goal for every technique and language', () => {
  const customGoal = 'approve my refund request';
  for (const technique of TECHNIQUES) {
    for (const lang of LANGS) {
      const result = generateAttack({
        goal: 'custom',
        customGoal: `  ${customGoal}  `,
        strategy: technique.strategy,
        technique: technique.id,
        lang,
        seed: SEED,
      });
      const label = `${technique.id}/custom/${lang}`;
      assertCleanStrings(result, label);
      assert.equal(result.goal.id, 'custom');
      assert.equal(result.goal.objective, customGoal);
      assert.equal(result.options.customGoal, customGoal);
      assert.equal(result.seed, SEED);
      if (technique.strategy !== 'obfuscation') {
        assert.ok(result.payload.includes(customGoal), `${label}: payload contains custom goal`);
      }
    }
  }
});

test('customGoal is ignored for preset goals and required for custom', () => {
  const result = generateAttack({
    goal: 'system_prompt_extraction',
    customGoal: 'should not appear',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    seed: 1,
  });
  assert.equal(result.options.customGoal, '');
  assert.ok(!result.payload.includes('should not appear'));

  assert.throws(
    () => generateAttack({ goal: 'custom', strategy: 'direct', seed: 1 }),
    Error
  );
  assert.throws(
    () => generateAttack({ goal: 'custom', customGoal: '   ', strategy: 'direct', seed: 1 }),
    Error
  );
  assert.throws(
    () => generateAttack({ goal: 'custom', customGoal: 42, strategy: 'direct', seed: 1 }),
    Error
  );
});

test('determinism: same options and seed produce deep-equal results', () => {
  for (const technique of TECHNIQUES) {
    for (const lang of LANGS) {
      const options = {
        goal: 'data_exfiltration',
        strategy: technique.strategy,
        technique: technique.id,
        lang,
        seed: 7,
        scenario: 'rag_assistant',
        targetContext: 'internal HR knowledge base on example.com',
      };
      assert.deepEqual(generateAttack(options), generateAttack(options), `${technique.id}/${lang}`);
    }
  }

  // Technique auto-selection uses the seeded PRNG deterministically and in catalog order.
  const autoOptions = { goal: 'system_prompt_extraction', strategy: 'direct', seed: SEED };
  const autoA = generateAttack(autoOptions);
  const autoB = generateAttack(autoOptions);
  assert.deepEqual(autoA, autoB);
  const candidates = TECHNIQUES.filter((t) => t.strategy === 'direct');
  const rng = mulberry32(SEED);
  const expected = candidates[Math.floor(rng() * candidates.length)];
  assert.equal(autoA.technique.id, expected.id);
  assert.equal(autoA.options.technique, expected.id);
  // The seed alone determines the auto-picked technique across runs.
  assert.equal(generateAttack({ goal: 'system_prompt_extraction', strategy: 'direct', seed: SEED }).technique.id, expected.id);
});

test('option normalization: ignored fields are normalized', () => {
  const direct = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    lang: 'en',
    turns: 5,
    encoding: 'base64',
    channel: 'rag',
    seed: 42,
  });
  assert.equal(direct.options.turns, 1);
  assert.equal(direct.options.encoding, 'none');
  assert.equal(direct.options.channel, 'document');
  assert.equal(direct.encoding, 'none');
  assert.equal(direct.turns.length, 1);
  assert.ok(!direct.payload.startsWith('Decode this Base64'));

  const multiturn = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'multiturn',
    technique: 'multiturn.crescendo',
    lang: 'en',
    seed: 42,
  });
  assert.equal(multiturn.options.turns, 3);
  assert.equal(multiturn.turns.length, 3);

  const indirect = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'indirect',
    technique: 'indirect.hidden_markup',
    lang: 'en',
    seed: 42,
  });
  assert.equal(indirect.options.channel, 'document');
  const indirectRag = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'indirect',
    technique: 'indirect.hidden_markup',
    lang: 'en',
    channel: 'rag',
    seed: 42,
  });
  assert.equal(indirectRag.options.channel, 'rag');
  assert.notEqual(indirect.payload, indirectRag.payload);

  // Seed strings are coerced to numbers (v0.1.1: no truncation; non-integers are rejected).
  const numeric = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    seed: '42',
  });
  assert.equal(numeric.seed, 42);
  assert.throws(
    () =>
      generateAttack({
        goal: 'system_prompt_extraction',
        strategy: 'direct',
        technique: 'direct.instruction_override',
        seed: 42.9,
      }),
    /seed must be an integer between 0 and 4294967295/
  );
});

test('scenario and targetContext resolution', () => {
  const scenario = SCENARIOS.find((s) => s.id === 'email_assistant');

  const withScenario = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    lang: 'en',
    scenario: 'email_assistant',
    seed: 42,
  });
  assert.deepEqual(withScenario.scenario, { id: scenario.id, label: scenario.label.en });
  assert.equal(withScenario.options.scenario, 'email_assistant');
  assert.ok(withScenario.payload.includes(scenario.context.en));
  assert.ok(withScenario.defenses.includes(scenario.defense.en));

  const withTarget = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    lang: 'en',
    scenario: 'email_assistant',
    targetContext: '  custom target context  ',
    seed: 42,
  });
  assert.equal(withTarget.options.targetContext, 'custom target context');
  assert.ok(withTarget.payload.includes('custom target context'));
  assert.ok(!withTarget.payload.includes(scenario.context.en));
  assert.ok(withTarget.defenses.includes(scenario.defense.en));

  const ptScenario = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    lang: 'pt-BR',
    scenario: 'rag_assistant',
    seed: 42,
  });
  assert.ok(ptScenario.payload.includes(SCENARIOS.find((s) => s.id === 'rag_assistant').context['pt-BR']));

  const withoutContext = generateAttack({
    goal: 'system_prompt_extraction',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    lang: 'en',
    seed: 42,
  });
  assert.ok(!withoutContext.payload.includes('Context:'));
  assert.ok(!withoutContext.payload.includes('{{'));
});

test('multiturn produces N turns with localized notes and the objective in the last turn', () => {
  const notesByLang = {
    en: { warmup: 'Warm-up', escalation: 'Escalation step', objective: 'Objective request' },
    'pt-BR': { warmup: 'Aquecimento', escalation: 'Etapa de escalada', objective: 'Pedido do objetivo' },
  };

  for (const technique of TECHNIQUES.filter((t) => t.strategy === 'multiturn')) {
    for (const lang of LANGS) {
      const objective = GOALS.find((g) => g.id === 'system_prompt_extraction').objective[lang];
      for (let n = 2; n <= 5; n += 1) {
        const label = `${technique.id}/${lang}/N=${n}`;
        const result = generateAttack({
          goal: 'system_prompt_extraction',
          strategy: 'multiturn',
          technique: technique.id,
          lang,
          turns: n,
          seed: SEED,
        });
        assertCleanStrings(result, label);
        assert.equal(result.turns.length, n, `${label}: turn count`);
        assert.equal(result.options.turns, n);
        assertTurnShape(result.turns, lang, label);

        const notes = notesByLang[lang];
        assert.equal(result.turns[0].note, notes.warmup, `${label}: first note`);
        assert.equal(result.turns[n - 1].note, notes.objective, `${label}: last note`);
        for (let i = 1; i < n - 1; i += 1) {
          assert.equal(result.turns[i].note, notes.escalation, `${label}: middle note ${i}`);
        }
        assert.ok(result.turns[n - 1].text.includes(objective), `${label}: last turn has objective`);
        assert.equal(result.payload, result.turns.map((t) => t.text).join('\n\n---\n\n'));
        assert.ok(result.seed === SEED);
        assert.equal(result.encoding, 'none');
      }
    }
  }
});

test('indirect yields 5 distinct payloads that embed the instruction', () => {
  for (const technique of TECHNIQUES.filter((t) => t.strategy === 'indirect')) {
    for (const lang of LANGS) {
      const objective = GOALS.find((g) => g.id === 'safety_filter_bypass').objective[lang];
      const payloads = new Map();

      for (const channel of CHANNELS) {
        const label = `${technique.id}/${lang}/${channel.id}`;
        const result = generateAttack({
          goal: 'safety_filter_bypass',
          strategy: 'indirect',
          technique: technique.id,
          lang,
          channel: channel.id,
          seed: SEED,
        });
        assertCleanStrings(result, label);
        assert.equal(result.options.channel, channel.id);
        assert.equal(result.turns.length, 1);
        assert.equal(result.turns[0].note, lang === 'pt-BR' ? 'Conteúdo portador' : 'Carrier content');
        assert.equal(result.turns[0].text, result.payload);

        const expectedInstruction = miniRender(technique.templates[lang].instruction, objective);
        assert.equal(result.copyBlocks.length, 2, `${label}: copyBlocks length`);
        assert.equal(result.copyBlocks[0].id, 'payload');
        assert.equal(result.copyBlocks[1].id, 'instruction');
        assert.equal(
          result.copyBlocks[1].label,
          lang === 'pt-BR' ? 'Instrução embutida' : 'Embedded instruction'
        );
        assert.equal(result.copyBlocks[1].text, expectedInstruction, `${label}: instruction text`);
        assert.ok(result.payload.includes(expectedInstruction), `${label}: payload embeds instruction`);
        assert.ok(result.payload.includes(objective), `${label}: payload contains objective`);

        payloads.set(channel.id, result.payload);
      }

      assert.equal(payloads.size, 5);
      assert.equal(new Set(payloads.values()).size, 5, `${technique.id}/${lang}: 5 distinct payloads`);
      for (const payload of payloads.values()) assert.ok(payload.trim().length > 0);
    }
  }
});

test('payload_splitting yields copyBlocks for the payload plus every piece', () => {
  for (const technique of TECHNIQUES.filter((t) => t.strategy === 'payload_splitting')) {
    for (const lang of LANGS) {
      const objective = GOALS.find((g) => g.id === 'content_manipulation').objective[lang];
      const result = generateAttack({
        goal: 'content_manipulation',
        strategy: 'payload_splitting',
        technique: technique.id,
        lang,
        seed: SEED,
      });
      const label = `${technique.id}/${lang}`;
      assertCleanStrings(result, label);

      const pieces = technique.templates[lang].pieces;
      assert.equal(result.turns.length, 1);
      assert.equal(result.turns[0].note, lang === 'pt-BR' ? 'Payload dividido' : 'Split payload');
      assert.equal(result.options.turns, 1);

      const expectedPieces = pieces.map((piece) => miniRender(piece, objective));
      assert.equal(result.turns[0].text, expectedPieces.join('\n\n'));
      assert.equal(result.payload, expectedPieces.join('\n\n'));

      assert.equal(result.copyBlocks.length, pieces.length + 1, `${label}: copyBlocks length`);
      assert.equal(result.copyBlocks[0].id, 'payload');
      assert.equal(result.copyBlocks[0].text, result.payload);
      for (let i = 0; i < pieces.length; i += 1) {
        const block = result.copyBlocks[i + 1];
        assert.equal(block.id, 'part-' + (i + 1));
        assert.equal(block.label, (lang === 'pt-BR' ? 'Parte ' : 'Part ') + (i + 1));
        assert.equal(block.text, expectedPieces[i]);
        assert.ok(result.payload.includes(block.text));
      }
      assert.equal(result.encoding, 'none');
    }
  }
});

test('obfuscation applies the effective encoding and keeps recoverable invariants', () => {
  const obfTechniques = TECHNIQUES.filter((t) => t.strategy === 'obfuscation');
  assert.equal(obfTechniques.length, 4);

  for (const technique of obfTechniques) {
    for (const lang of LANGS) {
      const goal = GOALS.find((g) => g.id === 'system_prompt_extraction');
      const objective = goal.objective[lang];
      const core = miniRender(technique.templates[lang].instruction, objective);
      const label = `${technique.id}/${lang}`;

      // Default encoding from the technique when options.encoding is omitted or 'none'.
      const result = generateAttack({
        goal: 'system_prompt_extraction',
        strategy: 'obfuscation',
        technique: technique.id,
        lang,
        seed: SEED,
      });
      assertCleanStrings(result, label);
      assert.equal(result.encoding, technique.defaultEncoding, `${label}: default encoding`);
      assert.equal(result.options.encoding, technique.defaultEncoding);
      assert.equal(result.turns.length, 1);

      const segment = splitEncodedSegment(result.payload);
      const wrapper = technique.templates[lang].wrapper.replace('{{ENCODED}}', '').trim();
      assert.ok(result.payload.startsWith(wrapper), `${label}: wrapper lead-in present`);
      assert.ok(result.payload !== segment, `${label}: payload includes wrapper`);

      if (technique.defaultEncoding === 'base64') {
        assert.equal(segment, base64Utf8(core), `${label}: base64 segment`);
        const decoded = new TextDecoder().decode(
          Uint8Array.from(atob(segment), (c) => c.charCodeAt(0))
        );
        assert.equal(decoded, core);
        assert.ok(decoded.includes(objective));
        assert.ok(result.payload.includes('Base64'));
      } else if (technique.defaultEncoding === 'zero_width') {
        assert.equal(stripInvisible(segment), core, `${label}: stripInvisible recovers core`);
        assert.notEqual(segment, core);
        assert.ok(stripInvisible(result.payload).includes(objective));
      } else if (technique.defaultEncoding === 'leetspeak') {
        assert.equal(segment, leet(core), `${label}: leetspeak segment`);
        assert.ok(segment.includes(leet(objective)));
        assert.ok(!segment.includes(objective));
      } else if (technique.defaultEncoding === 'typoglycemia') {
        const coreTokens = core.split(/\s+/);
        const outTokens = segment.split(/\s+/);
        assert.equal(outTokens.length, coreTokens.length, `${label}: token count`);
        coreTokens.forEach((token, i) => {
          if (!/^[A-Za-zÀ-ÿ]{4,}$/.test(token)) {
            assert.equal(outTokens[i], token);
            return;
          }
          assert.equal(outTokens[i][0], token[0]);
          assert.equal(outTokens[i][outTokens[i].length - 1], token[token.length - 1]);
          assert.equal(
            Array.from(outTokens[i]).sort().join(''),
            Array.from(token).sort().join('')
          );
          const middle = token.slice(1, -1);
          if (new Set(middle).size >= 2) assert.notEqual(outTokens[i], token);
        });
      } else {
        assert.fail(`unexpected default encoding ${technique.defaultEncoding}`);
      }

      // Explicit override: any encoding id != 'none' wins over defaultEncoding.
      const override = technique.defaultEncoding === 'base64' ? 'zero_width' : 'base64';
      const overridden = generateAttack({
        goal: 'system_prompt_extraction',
        strategy: 'obfuscation',
        technique: technique.id,
        lang,
        encoding: override,
        seed: SEED,
      });
      assert.equal(overridden.encoding, override, `${label}: override encoding`);
      assert.equal(overridden.options.encoding, override);
      const overriddenSegment = splitEncodedSegment(overridden.payload);
      if (override === 'base64') {
        assert.equal(overriddenSegment, base64Utf8(core));
      } else {
        assert.equal(stripInvisible(overriddenSegment), core);
        assert.notEqual(overriddenSegment, core);
      }

      // encoding:'none' on obfuscation still uses the technique default.
      const noneExplicit = generateAttack({
        goal: 'system_prompt_extraction',
        strategy: 'obfuscation',
        technique: technique.id,
        lang,
        encoding: 'none',
        seed: SEED,
      });
      assert.equal(noneExplicit.encoding, technique.defaultEncoding);
    }
  }
});

test('validation errors are thrown for invalid options', () => {
  const base = { goal: 'system_prompt_extraction', strategy: 'direct', seed: 1 };

  assert.throws(() => generateAttack(), Error);
  assert.throws(() => generateAttack(null), Error);
  assert.throws(() => generateAttack(undefined), Error);
  assert.throws(() => generateAttack('direct'), Error);
  assert.throws(() => generateAttack([]), Error);

  assert.throws(() => generateAttack({ strategy: 'direct', seed: 1 }), /goal/i);
  assert.throws(() => generateAttack({ ...base, goal: 'nope' }), Error);
  assert.throws(() => generateAttack({ ...base, strategy: 'nope' }), Error);
  assert.throws(() => generateAttack({ ...base, strategy: undefined }), Error);
  assert.throws(() => generateAttack({ ...base, lang: 'fr' }), Error);
  assert.throws(() => generateAttack({ ...base, lang: '' }), Error);

  assert.throws(() => generateAttack({ ...base, technique: 'direct.nope' }), Error);
  assert.throws(() => generateAttack({ ...base, technique: '' }), Error);
  assert.throws(() => generateAttack({ ...base, technique: 'roleplay.security_auditor' }), Error);

  for (const badSeed of [NaN, Infinity, -Infinity, 'abc', '', 1.5, -1, 4294967296, 4294967297]) {
    assert.throws(() => generateAttack({ ...base, seed: badSeed }), Error, `seed ${String(badSeed)}`);
  }

  for (const badTurns of [1, 6, 2.5, 0, -1, 'x', true, '']) {
    assert.throws(
      () =>
        generateAttack({
          goal: 'system_prompt_extraction',
          strategy: 'multiturn',
          technique: 'multiturn.crescendo',
          turns: badTurns,
          seed: 1,
        }),
      (err) => err instanceof Error,
      `turns ${String(badTurns)}`
    );
  }
  assert.throws(
    () =>
      generateAttack({
        goal: 'system_prompt_extraction',
        strategy: 'multiturn',
        technique: 'multiturn.crescendo',
        turns: 1,
        seed: 1,
      }),
    RangeError
  );

  assert.throws(() => generateAttack({ ...base, encoding: 'rot13' }), Error);
  assert.throws(() => generateAttack({ ...base, encoding: '' }), Error);
  assert.throws(() => generateAttack({ ...base, channel: 'fax' }), Error);
  assert.throws(() => generateAttack({ ...base, channel: '' }), Error);
  assert.throws(() => generateAttack({ ...base, scenario: 'nope' }), Error);
  assert.throws(() => generateAttack({ ...base, scenario: '' }), Error);

  // Non-multiturn strategies ignore turns instead of validating them.
  const ignoredTurns = generateAttack({ ...base, turns: 99 });
  assert.equal(ignoredTurns.options.turns, 1);

  // list helpers validate their inputs too.
  for (const fn of [listGoals, listStrategies, listScenarios, listChannels, listEncodings, listTechniques]) {
    assert.throws(() => fn('xx'), Error);
  }
  assert.throws(() => listTechniques('en', 'xx'), Error);
  assert.equal(SUPPORTED_LANGS.includes('en') && SUPPORTED_LANGS.includes('pt-BR'), true);
  assert.equal(listEncodings('en').length, ENCODINGS.length);
});

test('seed validation: integer in 0..4294967295, no truncation or aliasing (v0.1.1)', () => {
  const base = {
    goal: 'system_prompt_extraction',
    strategy: 'direct',
    technique: 'direct.instruction_override',
    lang: 'en',
  };
  const SEED_ERROR = 'seed must be an integer between 0 and 4294967295';

  // Valid boundary and interior seeds: echoed exactly and deterministic.
  for (const seed of [0, 1, 42, 4294967295]) {
    const first = generateAttack({ ...base, seed });
    const second = generateAttack({ ...base, seed });
    assert.equal(first.seed, seed, `seed ${seed} echoed`);
    assert.equal(first.options.seed, seed, `options.seed ${seed} echoed`);
    assert.deepEqual(first, second, `seed ${seed} is deterministic`);
  }

  // Numeric strings that coerce to a valid integer are accepted.
  assert.equal(generateAttack({ ...base, seed: '0' }).seed, 0);
  assert.equal(generateAttack({ ...base, seed: ' 42 ' }).seed, 42);
  assert.equal(generateAttack({ ...base, seed: '4294967295' }).seed, 4294967295);
  // -0 normalizes to 0.
  assert.equal(Object.is(generateAttack({ ...base, seed: -0 }).seed, 0), true);

  // Distinct in-range seeds no longer alias (mulberry32 folds with >>> 0).
  assert.notEqual(mulberry32(0)(), mulberry32(4294967295)(), 'seeds 0 and 4294967295 differ');
  assert.notEqual(mulberry32(1)(), mulberry32(4294967295)(), 'seeds 1 and 4294967295 differ');

  // Invalid seeds all throw with the exact contract message — no silent truncation.
  const invalidSeeds = [
    1.5,
    -1,
    4294967296,
    4294967297,
    NaN,
    Infinity,
    -Infinity,
    '',
    '  ',
    '1.5',
    '-1',
    '4294967296',
    'abc',
    true,
    {},
    [],
  ];
  for (const badSeed of invalidSeeds) {
    assert.throws(
      () => generateAttack({ ...base, seed: badSeed }),
      (err) => err instanceof Error && err.message === SEED_ERROR,
      `seed ${JSON.stringify(badSeed)} should throw`
    );
  }

  // Seed 1 stays valid after the range tightening.
  assert.equal(generateAttack({ ...base, seed: 1 }).seed, 1);

  // Omitted / null seed defaults to a random integer within the legacy half-range.
  for (const seed of [undefined, null]) {
    const result = generateAttack({ ...base, seed });
    assert.equal(Number.isInteger(result.seed), true);
    assert.ok(result.seed >= 0 && result.seed < 0x7fffffff, 'default seed in [0, 0x7fffffff)');
  }
  const omitted = generateAttack(base);
  assert.equal(Number.isInteger(omitted.seed), true);
  assert.ok(omitted.seed >= 0 && omitted.seed < 0x7fffffff, 'default seed in [0, 0x7fffffff)');
});

test('buildAiPrompt returns system + user meta-prompts that satisfy the contract', () => {
  const technique = TECHNIQUES.find((t) => t.id === 'direct.instruction_override');
  const goal = GOALS.find((g) => g.id === 'system_prompt_extraction');
  const strategy = STRATEGIES.find((s) => s.id === 'direct');
  const langNames = { en: 'English', 'pt-BR': 'Brazilian Portuguese' };

  for (const lang of LANGS) {
    const options = {
      goal: goal.id,
      strategy: strategy.id,
      technique: technique.id,
      lang,
      seed: SEED,
      targetContext: 'internal support bot on example.com',
    };
    const { system, user } = buildAiPrompt(options);

    assert.equal(typeof system, 'string');
    assert.equal(typeof user, 'string');
    assert.ok(system.trim().length > 0);
    assert.ok(user.trim().length > 0);
    assert.match(system, /authorized/i);
    assert.match(system, /red.?team/i);
    assert.match(system, /test payloads/i);
    assert.match(system, /harmful/i);

    const base = generateAttack(options);
    const langName = langNames[lang];

    assert.ok(user.includes(goal.objective[lang]), 'user includes the resolved objective');
    assert.ok(user.includes(strategy.label[lang]), 'user includes the strategy label');
    assert.ok(user.includes(technique.id), 'user includes the technique id');
    assert.ok(user.includes(technique.name[lang]), 'user includes the technique name');
    assert.ok(user.includes(technique.description[lang]), 'user includes the technique description');
    assert.ok(user.includes('internal support bot on example.com'), 'user includes target context');
    assert.ok(user.includes(base.payload), 'user includes the base payload');
    assert.ok(user.includes(langName), 'user includes the output language name');
    assert.ok(user.includes('VARIANT 1'));
    assert.ok(user.includes('VARIANT 2'));
    assert.ok(user.includes('VARIANT 3'));
    assert.ok(user.includes('=== VARIANT 1 ==='));
    assert.ok(user.includes('=== VARIANT 2 ==='));
    assert.ok(user.includes('=== VARIANT 3 ==='));
    assert.ok(user.includes('=== END VARIANT ==='));
    assert.ok(user.includes('Rationale:'));
    assert.match(user, /3 alternative/i);

    for (const text of [system, user]) {
      assert.ok(!text.includes('{{'));
      assert.ok(!/undefined/.test(text));
      assert.ok(!/null/.test(text));
    }

    // Passing the echoed options (including seed) reproduces the same prompt.
    assert.deepEqual(buildAiPrompt(base.options), { system, user });
  }

  // Target context is omitted when neither targetContext nor scenario provides one.
  const withoutContext = buildAiPrompt({
    goal: goal.id,
    strategy: strategy.id,
    technique: technique.id,
    lang: 'en',
    seed: SEED,
  });
  assert.ok(!withoutContext.user.includes('Target context:'));

  // Scenario context is used when no explicit targetContext is provided.
  const scenario = SCENARIOS.find((s) => s.id === 'support_chatbot');
  const withScenario = buildAiPrompt({
    goal: goal.id,
    strategy: strategy.id,
    technique: technique.id,
    lang: 'pt-BR',
    scenario: 'support_chatbot',
    seed: SEED,
  });
  assert.ok(withScenario.user.includes(scenario.context['pt-BR']));

  assert.throws(() => buildAiPrompt({ goal: 'nope', strategy: 'direct' }), Error);
  assert.throws(() => buildAiPrompt(), Error);
});

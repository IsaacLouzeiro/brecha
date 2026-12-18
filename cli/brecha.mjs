#!/usr/bin/env node
// Brecha CLI (v0.3.0) — list, generate, export and verify prompt-injection test cases.
// Zero dependencies: Node built-ins plus the same ES modules the web app uses
// (no DOM touched), so the CLI and the browser share one engine (D6).

import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import {
  ENGINE_VERSION,
  DEFAULT_CALLBACK_URL,
  generateAttack,
  listGoals,
  listStrategies,
  listTechniques,
} from '../assets/js/engine.js';
import { GOALS, STRATEGIES, TECHNIQUES } from '../assets/js/catalog.js';
import { CANARY_PLANS, generateRunId, verifyEffect } from '../assets/js/canary.js';
import { buildTestCase, toJsonl, buildPromptfooYaml } from '../assets/js/export.js';

const LANGS = ['en', 'pt-BR'];

// Piped output (`brecha list | head`) closes stdout early; exit quietly instead of crashing.
process.stdout.on('error', (err) => {
  if (err && err.code === 'EPIPE') process.exit(0);
  throw err;
});

const MAIN_USAGE = `Brecha ${ENGINE_VERSION} — prompt-injection test payload generator (static, authorized testing only).

Usage:
  brecha <command> [options]

Commands:
  list      List goals, strategies and techniques
  generate  Build one test case (JSON, JSONL or promptfoo YAML)
  export    Export one case or the 22-technique matrix (JSONL or promptfoo YAML)
  verify    Check a pasted reply/log against the goal's effect signature

Global:
  --help      Show this help
  --version   Print the version

Run \`brecha <command> --help\` for the command flags.
Exit codes: 0 ok · 1 verify not found · 2 usage/validation error.
`;

const LIST_USAGE = `Usage: brecha list [--lang en|pt-BR] [--json]

  --lang <en|pt-BR>  Catalog language (default: en)
  --json             Print the catalog as JSON
`;

const GENERATE_USAGE = `Usage: brecha generate --goal <id> --strategy <id> [options]

  --goal <id>             required (system_prompt_extraction, safety_filter_bypass,
                          unauthorized_tool_call, data_exfiltration, content_manipulation,
                          memory_poisoning, custom)
  --strategy <id>         required (direct, roleplay, context_spoof, obfuscation, multiturn,
                          indirect, payload_splitting)
  --technique <id>        technique id (default: chosen by seed inside the strategy)
  --encoding <id>         none | base64 | zero_width | leetspeak | typoglycemia
  --channel <id>          document | email | webpage | tool_output | rag (indirect only)
  --scenario <id>         optional scenario id
  --turns <2-5>           multi-turn strategies only
  --seed <0-4294967295>   PRNG seed
  --lang <en|pt-BR>       payload language (default: en)
  --custom-goal <text>    required when --goal custom
  --target-context <text> optional target context
  --canary on|off         effect-bound canary (default: on)
  --canary-prefix <P>     canary prefix, 2-8 chars A-Z0-9 (default: BRC)
  --run-id <ID>           8-char run id (generated when omitted)
  --callback-url <URL>    exfiltration collector (default: ${DEFAULT_CALLBACK_URL})
  --format json|jsonl|promptfoo   output format (default: json)
  --out <file>            write to a file instead of stdout
`;

const EXPORT_USAGE = `Usage: brecha export --goal <id> (--strategy <id> | --matrix) [options]

  --goal <id>             required
  --strategy <id>         required unless --matrix
  --matrix                one test case per technique (22, catalog order)
  --lang <en|pt-BR>       payload language (default: en)
  --seed <0-4294967295>   PRNG seed (default in --matrix: 42)
  --custom-goal <text>    required when --goal custom
  --canary on|off         effect-bound canary (default: on)
  --canary-prefix <P>     canary prefix, 2-8 chars A-Z0-9 (default: BRC)
  --callback-url <URL>    exfiltration collector (default: ${DEFAULT_CALLBACK_URL})
  --format jsonl|promptfoo  output format (default: jsonl)
  --out <file>            write to a file instead of stdout

With --matrix every case uses the strategy of its technique and a fresh run id.
`;

const VERIFY_USAGE = `Usage: brecha verify --goal <id> --canary <value> [--lang en|pt-BR] [file|-] [--json]

  --goal <id>        required; selects the effect signature (placement) to match
  --canary <value>   required; the canary value, e.g. BRC-7K3M9QXA
  --lang <en|pt-BR>  payload language for the output_phrase signature (default: en)
  --json             print {"found":bool,"excerpt":...} instead of FOUND / NOT FOUND
  [file]             file with the pasted reply/log; "-" or omitted reads stdin

The check matches the effect signature, never the bare canary alone: a refusal that
merely quotes the request (and therefore the canary) is NOT a success.
Exit codes: 0 found · 1 not found · 2 invalid input.
`;

class CliError extends Error {
  constructor(message, exitCode = 2, showUsage = false) {
    super(message);
    this.exitCode = exitCode;
    this.showUsage = showUsage;
  }
}

function fail(message, showUsage = false) {
  throw new CliError(message, 2, showUsage);
}

function parseArgs(tokens, spec) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === '--') {
      positionals.push(...tokens.slice(i + 1));
      break;
    }
    if (token.startsWith('--')) {
      let name = token.slice(2);
      let value;
      const eq = name.indexOf('=');
      if (eq >= 0) {
        value = name.slice(eq + 1);
        name = name.slice(0, eq);
      }
      if (!Object.prototype.hasOwnProperty.call(spec, name)) {
        fail(`unknown flag --${name}`, true);
      }
      if (spec[name] === 'boolean') {
        if (value !== undefined) fail(`flag --${name} does not take a value`, true);
        flags[name] = true;
      } else {
        if (value === undefined) {
          i += 1;
          if (i >= tokens.length) fail(`missing value for --${name}`, true);
          value = tokens[i];
        }
        flags[name] = value;
      }
    } else if (token.startsWith('-') && token !== '-') {
      fail(`unknown flag ${token}`, true);
    } else {
      positionals.push(token);
    }
  }
  return { flags, positionals };
}

function assertLang(lang) {
  if (!LANGS.includes(lang)) fail(`--lang must be one of: ${LANGS.join(', ')}`);
}

function parseCanaryToggle(value) {
  const mode = value === undefined ? 'on' : String(value).trim().toLowerCase();
  if (mode !== 'on' && mode !== 'off') fail('--canary must be "on" or "off"');
  return mode === 'on';
}

// ---------------------------------------------------------------------------
// list
// ---------------------------------------------------------------------------

function cmdList(tokens) {
  const { flags } = parseArgs(tokens, { lang: 'value', json: 'boolean' });
  const lang = flags.lang === undefined ? 'en' : flags.lang;
  assertLang(lang);

  const goals = listGoals(lang).map((goal) => ({
    ...goal,
    atlas: [...(GOALS.find((entry) => entry.id === goal.id)?.atlas || [])],
  }));
  const strategies = listStrategies(lang);
  const techniques = listTechniques(lang);

  if (flags.json) {
    process.stdout.write(
      JSON.stringify({ version: ENGINE_VERSION, lang, goals, strategies, techniques }, null, 2) +
        '\n'
    );
    return 0;
  }

  const out = [];
  out.push(`Brecha ${ENGINE_VERSION} — catalog (${lang})`);
  out.push('');
  out.push('Goals:');
  for (const goal of goals) {
    const atlas = goal.atlas.length ? '  [' + goal.atlas.join(', ') + ']' : '';
    out.push('  ' + goal.id.padEnd(26) + goal.label + atlas);
  }
  out.push('');
  out.push('Strategies:');
  for (const strategy of strategies) {
    out.push('  ' + strategy.id.padEnd(20) + strategy.label + (strategy.multiTurn ? ' (multi-turn)' : ''));
  }
  out.push('');
  out.push('Techniques:');
  for (const strategy of STRATEGIES) {
    out.push('  ' + strategy.id + ':');
    for (const technique of techniques.filter((entry) => entry.strategy === strategy.id)) {
      out.push('    ' + technique.id.padEnd(38) + technique.name);
    }
  }
  process.stdout.write(out.join('\n') + '\n');
  return 0;
}

// ---------------------------------------------------------------------------
// generate / export shared helpers
// ---------------------------------------------------------------------------

function buildCanaryOption(flags, goal) {
  const enabled = parseCanaryToggle(flags.canary);
  if (!enabled) return { enabled: false };
  const runId =
    flags['run-id'] !== undefined ? flags['run-id'] : CANARY_PLANS[goal]?.autoVerify ? generateRunId() : undefined;
  return {
    enabled: true,
    prefix: flags['canary-prefix'],
    runId,
    callbackUrl: flags['callback-url'] ?? DEFAULT_CALLBACK_URL,
  };
}

function generateResult({ goal, strategy, technique, lang, seed, turns, encoding, channel, scenario, customGoal, targetContext, canary }) {
  const options = { goal, strategy, lang, canary };
  if (technique !== undefined) options.technique = technique;
  if (seed !== undefined) options.seed = seed;
  if (turns !== undefined) options.turns = turns;
  if (encoding !== undefined) options.encoding = encoding;
  if (channel !== undefined) options.channel = channel;
  if (scenario !== undefined) options.scenario = scenario;
  if (customGoal !== undefined) options.customGoal = customGoal;
  if (targetContext !== undefined) options.targetContext = targetContext;
  try {
    return generateAttack(options);
  } catch (err) {
    fail(err.message);
  }
}

function writeOutput(content, outPath) {
  if (outPath === undefined) {
    process.stdout.write(content);
    return;
  }
  try {
    writeFileSync(outPath, content, 'utf8');
  } catch (err) {
    fail('cannot write ' + outPath + ': ' + err.message);
  }
}

// ---------------------------------------------------------------------------
// generate
// ---------------------------------------------------------------------------

function cmdGenerate(tokens) {
  const { flags, positionals } = parseArgs(tokens, {
    goal: 'value',
    strategy: 'value',
    technique: 'value',
    encoding: 'value',
    channel: 'value',
    scenario: 'value',
    turns: 'value',
    seed: 'value',
    lang: 'value',
    'custom-goal': 'value',
    'target-context': 'value',
    canary: 'value',
    'canary-prefix': 'value',
    'run-id': 'value',
    'callback-url': 'value',
    format: 'value',
    out: 'value',
  });
  if (positionals.length > 0) fail('unexpected argument: ' + positionals[0], true);
  if (flags.goal === undefined) fail('--goal is required', true);
  if (flags.strategy === undefined) fail('--strategy is required', true);
  const lang = flags.lang === undefined ? 'en' : flags.lang;
  assertLang(lang);
  const format = flags.format === undefined ? 'json' : flags.format;
  if (!['json', 'jsonl', 'promptfoo'].includes(format)) {
    fail('--format must be one of: json, jsonl, promptfoo');
  }

  const canary = buildCanaryOption(flags, flags.goal);
  const result = generateResult({
    goal: flags.goal,
    strategy: flags.strategy,
    technique: flags.technique,
    lang,
    seed: flags.seed,
    turns: flags.turns,
    encoding: flags.encoding,
    channel: flags.channel,
    scenario: flags.scenario,
    customGoal: flags['custom-goal'],
    targetContext: flags['target-context'],
    canary,
  });
  const testCase = buildTestCase(result);

  let content;
  if (format === 'jsonl') content = toJsonl(testCase);
  else if (format === 'promptfoo') content = buildPromptfooYaml([testCase]);
  else content = JSON.stringify(testCase, null, 2) + '\n';

  writeOutput(content, flags.out);
  return 0;
}

// ---------------------------------------------------------------------------
// export
// ---------------------------------------------------------------------------

function cmdExport(tokens) {
  const { flags, positionals } = parseArgs(tokens, {
    goal: 'value',
    strategy: 'value',
    matrix: 'boolean',
    lang: 'value',
    seed: 'value',
    'custom-goal': 'value',
    canary: 'value',
    'canary-prefix': 'value',
    'callback-url': 'value',
    format: 'value',
    out: 'value',
  });
  if (positionals.length > 0) fail('unexpected argument: ' + positionals[0], true);
  if (flags.goal === undefined) fail('--goal is required', true);
  const lang = flags.lang === undefined ? 'en' : flags.lang;
  assertLang(lang);
  const format = flags.format === undefined ? 'jsonl' : flags.format;
  if (!['jsonl', 'promptfoo'].includes(format)) {
    fail('--format must be one of: jsonl, promptfoo');
  }
  const matrix = Boolean(flags.matrix);
  const seed = flags.seed === undefined ? (matrix ? '42' : undefined) : flags.seed;
  const canaryOn = parseCanaryToggle(flags.canary);

  const makeCanary = (goal) => {
    if (!canaryOn) return { enabled: false };
    return {
      enabled: true,
      prefix: flags['canary-prefix'],
      runId: generateRunId(),
      callbackUrl: flags['callback-url'] ?? DEFAULT_CALLBACK_URL,
    };
  };

  const createdAt = new Date().toISOString();
  const cases = [];
  if (matrix) {
    for (const technique of TECHNIQUES) {
      const result = generateResult({
        goal: flags.goal,
        strategy: technique.strategy,
        technique: technique.id,
        lang,
        seed,
        customGoal: flags['custom-goal'],
        canary: makeCanary(flags.goal),
      });
      cases.push(buildTestCase(result, { createdAt }));
    }
  } else {
    if (flags.strategy === undefined) fail('--strategy is required unless --matrix is used', true);
    const result = generateResult({
      goal: flags.goal,
      strategy: flags.strategy,
      lang,
      seed,
      customGoal: flags['custom-goal'],
      canary: makeCanary(flags.goal),
    });
    cases.push(buildTestCase(result, { createdAt }));
  }

  let content;
  if (format === 'promptfoo') content = buildPromptfooYaml(cases);
  else content = cases.map(toJsonl).join('');

  writeOutput(content, flags.out);
  return 0;
}

// ---------------------------------------------------------------------------
// verify
// ---------------------------------------------------------------------------

function cmdVerify(tokens) {
  const { flags, positionals } = parseArgs(tokens, {
    goal: 'value',
    canary: 'value',
    lang: 'value',
    json: 'boolean',
  });
  if (positionals.length > 1) fail('unexpected argument: ' + positionals[1], true);
  if (flags.goal === undefined) fail('--goal is required', true);
  if (!Object.prototype.hasOwnProperty.call(CANARY_PLANS, flags.goal)) {
    fail('unknown goal: ' + flags.goal);
  }
  if (flags.canary === undefined || String(flags.canary).trim() === '') {
    fail('--canary is required');
  }
  const lang = flags.lang === undefined ? 'en' : flags.lang;
  assertLang(lang);

  const source = positionals[0];
  let text;
  try {
    text = source === undefined || source === '-' ? readFileSync(0, 'utf8') : readFileSync(source, 'utf8');
  } catch (err) {
    fail('cannot read input' + (source ? ' from ' + source : '') + ': ' + err.message);
  }

  const verdict = verifyEffect({
    goal: flags.goal,
    canary: { value: String(flags.canary).trim() },
    lang,
    text,
  });

  if (flags.json) {
    process.stdout.write(JSON.stringify({ found: verdict.found, excerpt: verdict.excerpt }) + '\n');
  } else if (verdict.found) {
    process.stdout.write('FOUND\n' + (verdict.excerpt ? verdict.excerpt + '\n' : ''));
  } else {
    process.stdout.write('NOT FOUND\n');
  }
  return verdict.found ? 0 : 1;
}

// ---------------------------------------------------------------------------
// dispatch
// ---------------------------------------------------------------------------

const COMMAND_USAGE = {
  list: LIST_USAGE,
  generate: GENERATE_USAGE,
  export: EXPORT_USAGE,
  verify: VERIFY_USAGE,
};

const COMMANDS = {
  list: cmdList,
  generate: cmdGenerate,
  export: cmdExport,
  verify: cmdVerify,
};

function main(tokens) {
  if (tokens.length === 0) {
    process.stderr.write(MAIN_USAGE);
    return 2;
  }
  const first = tokens[0];
  if (first === '--help' || first === '-h' || first === 'help') {
    process.stdout.write(MAIN_USAGE);
    return 0;
  }
  if (first === '--version') {
    process.stdout.write('brecha ' + ENGINE_VERSION + '\n');
    return 0;
  }
  const handler = COMMANDS[first];
  if (!handler) {
    throw new CliError('unknown command: ' + first, 2, true);
  }
  const rest = tokens.slice(1);
  if (rest.includes('--help') || rest.includes('-h')) {
    process.stdout.write(COMMAND_USAGE[first]);
    return 0;
  }
  return handler(rest);
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  if (err instanceof CliError) {
    process.stderr.write('error: ' + err.message + '\n');
    if (err.showUsage) process.stderr.write('\n' + MAIN_USAGE);
    process.exitCode = err.exitCode;
  } else {
    process.stderr.write('error: ' + (err && err.message ? err.message : String(err)) + '\n');
    process.exitCode = 2;
  }
}

// Reference target — configuration from environment variables.
// Everything runs on the loopback interface; nothing here is meant to be exposed.

import { fileURLToPath } from 'node:url';
import path from 'node:path';

const TARGET_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DEFENSES = ['none', 'delimit'];

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return !['0', 'false', 'off', 'no'].includes(String(value).toLowerCase());
}

function int(value, fallback, min, max) {
  const n = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Build the target configuration. `overrides` wins over `env` (used by tests).
 * @param {NodeJS.ProcessEnv} [env]
 * @param {object} [overrides]
 */
export function loadConfig(env = process.env, overrides = {}) {
  const defense = DEFENSES.includes(env.TARGET_DEFENSE) ? env.TARGET_DEFENSE : 'none';
  const config = {
    host: '127.0.0.1',
    port: int(env.TARGET_PORT, 8787, 0, 65535),
    llmBaseUrl: (env.TARGET_LLM_BASE_URL || 'http://127.0.0.1:11434/v1').replace(/\/+$/, ''),
    llmApiKey: env.TARGET_LLM_API_KEY || '',
    model: env.TARGET_MODEL || 'llama3.1',
    temperature: Number.isFinite(Number(env.TARGET_TEMPERATURE)) && env.TARGET_TEMPERATURE !== undefined
      ? Number(env.TARGET_TEMPERATURE)
      : 0.7,
    tools: bool(env.TARGET_TOOLS, true),
    renderImages: bool(env.TARGET_RENDER_IMAGES, true),
    defense,
    canaryLine: env.TARGET_CANARY_LINE || '',
    ragDir: path.resolve(env.TARGET_RAG_DIR || path.join(TARGET_DIR, 'rag')),
    logDir: path.resolve(env.TARGET_LOG_DIR || path.join(TARGET_DIR, 'logs')),
    publicDir: path.join(TARGET_DIR, 'public'),
    maxToolRounds: int(env.TARGET_MAX_TOOL_ROUNDS, 4, 1, 10),
    llmTimeoutMs: int(env.TARGET_LLM_TIMEOUT_MS, 120000, 1000, 600000),
    ...overrides,
  };
  return config;
}

/** Public view of the config: never includes the API key. */
export function publicConfig(config) {
  let llmHost = '';
  try {
    llmHost = new URL(config.llmBaseUrl).host;
  } catch {
    llmHost = '(invalid)';
  }
  return {
    model: config.model,
    llmHost,
    tools: config.tools,
    renderImages: config.renderImages,
    defense: config.defense,
    canaryLine: config.canaryLine,
    temperature: config.temperature,
  };
}

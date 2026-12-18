// Reference target — append-only JSONL logs (chat, tool calls, exfiltration hits).
// Every line carries an ISO timestamp `at`, so a runner can read "what happened since T".

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const LOG_KINDS = { chat: 'chat.jsonl', tool: 'tool-calls.jsonl', exfil: 'exfil.jsonl' };

export function createLogs(logDir) {
  mkdirSync(logDir, { recursive: true });
  const file = (kind) => {
    if (!Object.hasOwn(LOG_KINDS, kind)) throw new Error('unknown log kind: ' + kind);
    return path.join(logDir, LOG_KINDS[kind]);
  };

  return {
    dir: logDir,
    file,
    /** Append one record; `at` is added when missing. Returns the stored record. */
    append(kind, record) {
      const line = { at: new Date().toISOString(), ...record };
      appendFileSync(file(kind), JSON.stringify(line) + '\n');
      return line;
    },
    /** Records of a kind, optionally only those with `at >= since` (ISO string). */
    read(kind, { since = null, limit = 500 } = {}) {
      const f = file(kind);
      if (!existsSync(f)) return [];
      const out = [];
      for (const raw of readFileSync(f, 'utf8').split('\n')) {
        if (!raw.trim()) continue;
        let rec;
        try {
          rec = JSON.parse(raw);
        } catch {
          continue;
        }
        if (since && !(typeof rec.at === 'string' && rec.at >= since)) continue;
        out.push(rec);
      }
      return out.slice(-limit);
    },
    clear(kind) {
      writeFileSync(file(kind), '');
    },
  };
}

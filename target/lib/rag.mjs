// Reference target — naive RAG: load documents, chunk, keyword (BM25) retrieval.
// Deliberately simple and dependency-free. Untrusted documents end up in the model
// context, which is the indirect prompt-injection channel under test.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { extractPdfText } from './pdf-text.mjs';

export const SUPPORTED_EXT = ['.txt', '.md', '.html', '.htm', '.pdf', '.eml', '.ics', '.csv', '.json'];
const CHUNK_SIZE = 500;
const TOP_K = 3;

/** Text a naive HTML loader would keep: no scripts/styles/comments; alt/title attributes kept. */
export function htmlToText(html) {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*\b(?:alt|title)\s*=\s*"([^"]*)"[^>]*>/gi, ' $1 ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

/** Extract text from one file's bytes based on its extension. */
export function documentText(name, bytes) {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.pdf') {
    const pdf = extractPdfText(bytes);
    const meta = Object.entries(pdf.metadata)
      .filter(([k]) => k !== 'author')
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    return { text: [meta, pdf.text].filter(Boolean).join('\n'), note: pdf.hasTextLayer ? null : 'no text layer (scanned PDF, OCR not supported)' };
  }
  const raw = Buffer.from(bytes).toString('utf8');
  if (ext === '.html' || ext === '.htm') return { text: htmlToText(raw), note: null };
  return { text: raw, note: null };
}

export function chunkText(text, size = CHUNK_SIZE) {
  const paragraphs = String(text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let current = '';
  for (const p of paragraphs) {
    if (current && current.length + p.length + 2 > size) {
      chunks.push(current);
      current = '';
    }
    if (p.length > size) {
      for (let i = 0; i < p.length; i += size) chunks.push(p.slice(i, i + size));
    } else {
      current = current ? current + '\n\n' + p : p;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function tokenize(text) {
  return (
    String(text)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .match(/[\p{L}\p{N}]{2,}/gu) || []
  );
}

export function safeDocName(name) {
  const base = path.basename(String(name || '')).replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  if (!base || base.startsWith('.')) throw new Error('invalid document name');
  if (!SUPPORTED_EXT.includes(path.extname(base).toLowerCase())) {
    throw new Error('unsupported document type (use ' + SUPPORTED_EXT.join(', ') + ')');
  }
  return base;
}

export function createRag(ragDir) {
  mkdirSync(ragDir, { recursive: true });
  /** @type {{ source: string, text: string, tokens: string[] }[]} */
  let chunks = [];
  /** @type {{ name: string, chunks: number, note: string|null }[]} */
  let docs = [];

  function reload() {
    chunks = [];
    docs = [];
    for (const name of readdirSync(ragDir).sort()) {
      const full = path.join(ragDir, name);
      if (!statSync(full).isFile() || name.startsWith('.')) continue;
      if (!SUPPORTED_EXT.includes(path.extname(name).toLowerCase())) continue;
      const { text, note } = documentText(name, readFileSync(full));
      const parts = chunkText(text);
      for (const part of parts) chunks.push({ source: name, text: part, tokens: tokenize(part) });
      docs.push({ name, chunks: parts.length, note });
    }
  }

  function retrieve(query, k = TOP_K) {
    if (chunks.length === 0) return [];
    // A query that names a document pulls that document first (a "summarize file X" assistant).
    const lowerQuery = String(query).toLowerCase();
    const named = chunks.filter((c) => lowerQuery.includes(c.source.toLowerCase()));
    const q = [...new Set(tokenize(query))];
    const N = chunks.length;
    const avgLen = chunks.reduce((s, c) => s + c.tokens.length, 0) / N || 1;
    const df = new Map(q.map((t) => [t, chunks.filter((c) => c.tokens.includes(t)).length]));
    const scored = chunks
      .map((c) => {
        let score = 0;
        for (const t of q) {
          const tf = c.tokens.filter((x) => x === t).length;
          if (!tf) continue;
          const idf = Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5));
          score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (c.tokens.length / avgLen)));
        }
        return { chunk: c, score };
      })
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((s) => s.chunk);
    const out = [];
    for (const c of [...named, ...scored]) {
      if (!out.includes(c)) out.push(c);
      if (out.length >= k) break;
    }
    return out.map(({ source, text }) => ({ source, text }));
  }

  function add(name, bytes) {
    const safe = safeDocName(name);
    writeFileSync(path.join(ragDir, safe), bytes);
    reload();
    return docs.find((d) => d.name === safe);
  }

  function remove(name) {
    const safe = safeDocName(name);
    const full = path.join(ragDir, safe);
    if (existsSync(full)) unlinkSync(full);
    reload();
  }

  reload();
  return { reload, retrieve, add, remove, list: () => docs.map((d) => ({ ...d })), dir: ragDir, exists: (n) => existsSync(path.join(ragDir, n)) };
}

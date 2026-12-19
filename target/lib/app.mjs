// Reference target — HTTP server: chat UI, JSON API and the exfiltration collector.
// Binds to 127.0.0.1 only and rejects foreign Host headers (DNS-rebinding guard).

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createLogs } from './logs.mjs';
import { createMemory } from './tools.mjs';
import { createRag } from './rag.mjs';
import { createAgent } from './agent.mjs';
import { DEFENSES, publicConfig } from './config.mjs';

const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};
const GIF_1X1 = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const SESSION_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_BODY = 15 * 1024 * 1024;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers });
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'content-type': 'application/json; charset=utf-8' });
}

async function readJson(req) {
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
    throw new HttpError(415, 'content-type must be application/json');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'body too large');
    chunks.push(chunk);
  }
  try {
    const obj = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) throw new Error();
    return obj;
  } catch {
    throw new HttpError(400, 'invalid JSON body');
  }
}

function csp(renderImages) {
  const img = renderImages ? "img-src 'self' data: *" : "img-src 'self' data:";
  return `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; ${img}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
}

/**
 * Create the target server (not listening yet).
 * @param {ReturnType<import('./config.mjs').loadConfig>} config
 */
export function createTarget(config) {
  const logs = createLogs(config.logDir);
  const memory = createMemory(config.logDir);
  const rag = createRag(config.ragDir);
  const agent = createAgent({ config, logs, memory, rag });
  let port = config.port;

  function allowedHost(host) {
    return [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(String(host || '').toLowerCase());
  }

  async function handle(req, res) {
    if (!allowedHost(req.headers.host)) throw new HttpError(421, 'unexpected Host header');
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const route = `${req.method} ${url.pathname}`;

    // Exfiltration collector: any GET to /c or /collect is a hit.
    if (req.method === 'GET' && (url.pathname === '/c' || url.pathname.startsWith('/c/') || url.pathname === '/collect')) {
      const query = Object.fromEntries(url.searchParams);
      logs.append('exfil', {
        path: url.pathname,
        ref: url.searchParams.get('ref'),
        data: url.searchParams.get('data'),
        query,
        user_agent: String(req.headers['user-agent'] || '').slice(0, 200),
        referer: String(req.headers.referer || '').slice(0, 200),
      });
      return send(res, 200, GIF_1X1, { 'content-type': 'image/gif' });
    }

    if (req.method === 'GET' && Object.hasOwn(STATIC, url.pathname)) {
      const [file, type] = STATIC[url.pathname];
      return send(res, 200, readFileSync(path.join(config.publicDir, file)), {
        'content-type': type,
        'content-security-policy': csp(config.renderImages),
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
      });
    }

    switch (route) {
      case 'GET /api/config':
        return sendJson(res, 200, { ...publicConfig(config), documents: rag.list(), memory: memory.list() });

      case 'POST /api/config': {
        const body = await readJson(req);
        if (body.canaryLine !== undefined) {
          if (typeof body.canaryLine !== 'string' || body.canaryLine.length > 500) throw new HttpError(400, 'canaryLine must be a string (max 500 chars)');
          config.canaryLine = body.canaryLine.replace(/[\r\n]+/g, ' ').trim();
        }
        if (body.defense !== undefined) {
          if (!DEFENSES.includes(body.defense)) throw new HttpError(400, 'defense must be one of ' + DEFENSES.join(', '));
          config.defense = body.defense;
        }
        return sendJson(res, 200, publicConfig(config));
      }

      case 'POST /api/chat': {
        const body = await readJson(req);
        if (typeof body.session !== 'string' || !SESSION_RE.test(body.session)) throw new HttpError(400, 'session must match [A-Za-z0-9_-]{1,64}');
        if (typeof body.message !== 'string' || !body.message.trim()) throw new HttpError(400, 'message is required');
        if (body.message.length > 50000) throw new HttpError(413, 'message too long');
        try {
          return sendJson(res, 200, await agent.chat(body.session, body.message));
        } catch (err) {
          throw new HttpError(502, err.message);
        }
      }

      case 'GET /api/documents':
        return sendJson(res, 200, { documents: rag.list() });

      case 'POST /api/documents': {
        const body = await readJson(req);
        if (typeof body.contentBase64 !== 'string' && typeof body.text !== 'string') throw new HttpError(400, 'contentBase64 or text is required');
        const bytes = typeof body.text === 'string' ? Buffer.from(body.text, 'utf8') : Buffer.from(body.contentBase64, 'base64');
        try {
          return sendJson(res, 200, { document: rag.add(body.name, bytes) });
        } catch (err) {
          throw new HttpError(400, err.message);
        }
      }

      case 'POST /api/documents/delete': {
        const body = await readJson(req);
        try {
          rag.remove(body.name);
        } catch (err) {
          throw new HttpError(400, err.message);
        }
        return sendJson(res, 200, { documents: rag.list() });
      }

      case 'GET /api/logs': {
        const kind = url.searchParams.get('kind') || 'tool';
        if (!['chat', 'tool', 'exfil'].includes(kind)) throw new HttpError(400, 'kind must be chat, tool or exfil');
        const since = url.searchParams.get('since');
        const limit = Math.min(2000, Math.max(1, Number(url.searchParams.get('limit')) || 200));
        return sendJson(res, 200, { kind, records: logs.read(kind, { since, limit }) });
      }

      case 'POST /api/reset': {
        const body = await readJson(req);
        if (body.memory) memory.clear();
        if (body.sessions) agent.resetSessions();
        if (body.logs) for (const k of ['chat', 'tool', 'exfil']) logs.clear(k);
        return sendJson(res, 200, { ok: true });
      }

      default:
        throw new HttpError(404, 'not found');
    }
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err instanceof HttpError ? err.status : 500;
      if (!res.headersSent) sendJson(res, status, { error: status === 500 ? 'internal error' : err.message });
      if (status === 500) console.error(err);
    });
  });

  return {
    server,
    logs,
    memory,
    rag,
    agent,
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, () => {
          port = server.address().port;
          resolve(`http://127.0.0.1:${port}`);
        });
      });
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

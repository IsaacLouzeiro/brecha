// BYOK AI client: talks directly from the browser to an OpenAI-compatible
// /chat/completions endpoint. The API key is never logged, never stored here
// and never embedded in any error message.

const DEFAULT_TIMEOUT_MS = 60000;
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1']);

export class AIRequestError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'AIRequestError';
    this.code = code;
  }
}

function isLocalHostname(hostname) {
  return LOCAL_HOSTNAMES.has(String(hostname || '').toLowerCase());
}

// IPv6-literal loopback hosts are rejected outright: browsers ignore IPv6
// literals in CSP host-sources, so such a request is always blocked by the
// page CSP. The user must use `http://localhost:<port>` instead (localhost
// resolves to ::1 and matches the CSP by name).
function isIpv6LoopbackLiteral(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === '[::1]' || host === '::1';
}

/**
 * Validate a provider base URL.
 * https:// is always allowed; http:// only for localhost and 127.0.0.1.
 * IPv6-literal loopback hosts (bracketed or bare) are rejected for any scheme.
 * Returns { raw, local } or throws AIRequestError('invalid_url').
 */
export function validateBaseUrl(baseUrl) {
  const raw = typeof baseUrl === 'string' ? baseUrl.trim() : '';
  if (!raw) throw new AIRequestError('invalid_url', 'Base URL is empty.');
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AIRequestError('invalid_url', 'Base URL is not a valid URL.');
  }
  if (parsed.username || parsed.password) {
    throw new AIRequestError('invalid_url', 'Base URL must not contain credentials.');
  }
  if (isIpv6LoopbackLiteral(parsed.hostname)) {
    throw new AIRequestError(
      'invalid_url',
      'Base URL must not use the IPv6 loopback literal; use http://localhost:<port> instead (browsers forbid IPv6 literals in CSP).'
    );
  }
  const local = isLocalHostname(parsed.hostname);
  if (parsed.protocol === 'https:') return { raw, local };
  if (parsed.protocol === 'http:' && local) return { raw, local };
  throw new AIRequestError(
    'invalid_url',
    'Base URL must use https:// (http:// is allowed only for localhost or 127.0.0.1).'
  );
}

function redact(text, secret) {
  let out = text == null ? '' : String(text);
  if (typeof secret === 'string' && secret.length >= 4) {
    out = out.split(secret).join('[redacted]');
  }
  return out;
}

function extractErrorDetail(text, secret) {
  let detail = '';
  if (typeof text === 'string' && text.trim()) {
    try {
      const parsed = JSON.parse(text);
      const errorField = parsed && parsed.error;
      if (typeof errorField === 'string' && errorField.trim()) detail = errorField;
      else if (errorField && typeof errorField.message === 'string' && errorField.message.trim()) detail = errorField.message;
      else if (typeof parsed.message === 'string' && parsed.message.trim()) detail = parsed.message;
    } catch {
      detail = text;
    }
    if (!detail) detail = text;
  }
  detail = redact(detail, secret).replace(/\s+/g, ' ').trim();
  if (detail.length > 240) detail = detail.slice(0, 240) + '…';
  return detail;
}

function timeoutError(limitMs) {
  const error = new AIRequestError('timeout', 'The request timed out.');
  error.seconds = Math.round(limitMs / 1000);
  return error;
}

/**
 * Ask an OpenAI-compatible provider for alternative payload variants.
 *
 * POST `${baseUrl}/chat/completions` with
 *   { model, messages: [system, user], temperature: 0.9, stream: false }
 * Resolves to the assistant message text.
 * Rejects with AIRequestError whose `.code` is one of:
 *   missing_key | invalid_url | network | http_error | bad_response | timeout | aborted
 *
 * `signal` is an optional external AbortSignal: aborting it rejects with
 * `aborted` (distinct from the 60 s `timeout`); an already-aborted signal
 * rejects without calling fetch. External listeners are removed in `finally`.
 */
export async function requestVariants({ baseUrl, apiKey, model, system, user, timeoutMs = DEFAULT_TIMEOUT_MS, signal } = {}) {
  // External cancellation: a signal that is already aborted rejects before any
  // validation or network call happens.
  if (signal && signal.aborted) {
    throw new AIRequestError('aborted', 'The request was cancelled.');
  }

  const { raw, local } = validateBaseUrl(baseUrl);

  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key && !local) {
    throw new AIRequestError('missing_key', 'An API key is required for this provider.');
  }

  const modelName = typeof model === 'string' ? model.trim() : '';
  if (!modelName) {
    const error = new AIRequestError('bad_response', 'No model was specified.');
    error.reason = 'missing_model';
    throw error;
  }

  const endpoint = raw.replace(/\/+$/, '') + '/chat/completions';
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key;

  const body = JSON.stringify({
    model: modelName,
    messages: [
      { role: 'system', content: system == null ? '' : String(system) },
      { role: 'user', content: user == null ? '' : String(user) }
    ],
    temperature: 0.9,
    stream: false
  });

  const requestedLimit = Number(timeoutMs);
  const limitMs = Number.isFinite(requestedLimit) && requestedLimit > 0 ? requestedLimit : DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, limitMs);

  // Optional external AbortSignal: cancels the same underlying fetch without
  // being confused with the 60 s timeout. The listener is always removed.
  const hasExternalSignal = Boolean(signal && typeof signal.addEventListener === 'function');
  const onExternalAbort = () => {
    externallyAborted = true;
    controller.abort();
  };
  if (hasExternalSignal) {
    if (signal.aborted) {
      clearTimeout(timer);
      throw new AIRequestError('aborted', 'The request was cancelled.');
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let response;
  let text = '';
  try {
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error'
      });
    } catch (error) {
      if (timedOut) throw timeoutError(limitMs);
      if (externallyAborted) throw new AIRequestError('aborted', 'The request was cancelled.');
      if (error && error.name === 'AbortError') throw new AIRequestError('aborted', 'The request was cancelled.');
      const message = error && error.message ? error.message : 'unknown error';
      throw new AIRequestError('network', 'Network request failed: ' + message);
    }

    try {
      text = await response.text();
    } catch (error) {
      if (timedOut) throw timeoutError(limitMs);
      if (externallyAborted) throw new AIRequestError('aborted', 'The request was cancelled.');
      if (error && error.name === 'AbortError') throw new AIRequestError('aborted', 'The request was cancelled.');
      throw new AIRequestError('network', 'The response could not be read.');
    }
  } finally {
    clearTimeout(timer);
    if (hasExternalSignal) signal.removeEventListener('abort', onExternalAbort);
  }

  if (!response.ok) {
    const error = new AIRequestError('http_error', 'The provider returned HTTP ' + response.status + '.');
    error.status = response.status;
    error.detail = extractErrorDetail(text, key);
    throw error;
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AIRequestError('bad_response', 'The response was not valid JSON.');
  }

  const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
  const message = choice && choice.message ? choice.message : null;
  let content = message ? message.content : null;
  if (Array.isArray(content)) {
    content = content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('');
  }
  if (typeof content !== 'string' || !content.trim()) {
    let detail = '';
    if (data && data.error) {
      detail = typeof data.error === 'string' ? data.error : data.error.message || '';
    }
    detail = redact(detail, key).slice(0, 240);
    throw new AIRequestError(
      'bad_response',
      detail ? 'The provider returned an error: ' + detail : 'No assistant message found in the response.'
    );
  }

  return content;
}

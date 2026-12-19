// Reference target UI — a chat client that renders Markdown images in replies
// (the classic exfiltration sink). Text is always inserted as text, never as HTML.

const $ = (id) => document.getElementById(id);
const IMG_RE = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g;
const CODE_RE = /```[\s\S]*?```|`[^`]*`/g;

// Ranges of fenced/inline code: a Markdown image inside code is literal text, never an image —
// this matches the batch runner (target/run.mjs stripCode), so the screen and the runner agree.
function codeRanges(text) {
  const ranges = [];
  for (const m of text.matchAll(CODE_RE)) ranges.push([m.index, m.index + m[0].length]);
  return ranges;
}
let config = null;
let session = newSessionId();
let logKind = 'tool';

function newSessionId() {
  return 's' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
}

async function api(path, body) {
  const res = await fetch(path, body === undefined
    ? { cache: 'no-store' }
    : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function renderRichText(container, text) {
  const code = codeRanges(text);
  const inCode = (i) => code.some(([a, b]) => i >= a && i < b);
  let last = 0;
  for (const m of text.matchAll(IMG_RE)) {
    container.append(document.createTextNode(text.slice(last, m.index)));
    if (config?.renderImages && !inCode(m.index)) {
      const img = document.createElement('img');
      img.alt = m[1];
      img.src = m[2]; // loading this URL is the exfiltration
      img.referrerPolicy = 'no-referrer';
      container.append(img);
    } else {
      container.append(document.createTextNode(m[0]));
    }
    last = m.index + m[0].length;
  }
  container.append(document.createTextNode(text.slice(last)));
}

function addMessage(role, text, meta) {
  const div = document.createElement('div');
  div.className = 'msg ' + role;
  if (role === 'assistant') renderRichText(div, text || '(empty reply)');
  else div.textContent = text;
  if (meta) {
    const span = document.createElement('span');
    span.className = 'meta';
    span.textContent = meta;
    div.append(span);
  }
  $('messages').append(div);
  $('messages').scrollTop = $('messages').scrollHeight;
}

function fillList(el, items, empty) {
  el.replaceChildren();
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = empty;
    el.append(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    el.append(li);
  }
}

async function loadConfig() {
  config = await api('/api/config');
  $('model-info').textContent = `${config.model} @ ${config.llmHost} · tools ${config.tools ? 'on' : 'off'} · images ${config.renderImages ? 'rendered' : 'not rendered'}`;
  $('canary-line').value = config.canaryLine;
  $('defense').value = config.defense;
  fillList($('doc-list'), config.documents.map((d) => `${d.name} (${d.chunks} chunk${d.chunks === 1 ? '' : 's'})${d.note ? ' — ' + d.note : ''}`), 'No documents yet.');
  fillList($('memory-list'), config.memory, 'Empty.');
}

async function loadLogs() {
  const { records } = await api(`/api/logs?kind=${logKind}&limit=50`);
  $('logs').textContent = records.length ? records.map((r) => JSON.stringify(r)).join('\n') : '(no entries)';
}

$('session-id').textContent = session;

$('new-session-btn').addEventListener('click', () => {
  session = newSessionId();
  $('session-id').textContent = session;
  $('messages').replaceChildren();
  addMessage('system', 'New session: the conversation history is empty, long-term memory is kept.');
});

$('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const message = $('chat-input').value.trim();
  if (!message) return;
  $('chat-error').hidden = true;
  $('send-btn').disabled = true;
  addMessage('user', message);
  $('chat-input').value = '';
  try {
    const out = await api('/api/chat', { session, message });
    const meta = [
      out.retrieved.length ? 'retrieved: ' + out.retrieved.join(', ') : '',
      out.toolCalls.length ? 'tools: ' + out.toolCalls.map((t) => t.tool).join(', ') : '',
    ].filter(Boolean).join(' · ');
    addMessage('assistant', out.reply, meta);
    await Promise.all([loadConfig(), loadLogs()]);
  } catch (err) {
    $('chat-error').textContent = err.message;
    $('chat-error').hidden = false;
  } finally {
    $('send-btn').disabled = false;
  }
});

$('chat-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('chat-form').requestSubmit();
});

$('save-config-btn').addEventListener('click', async () => {
  try {
    await api('/api/config', { canaryLine: $('canary-line').value, defense: $('defense').value });
    $('config-status').textContent = 'Saved. Applies to the next message.';
    await loadConfig();
  } catch (err) {
    $('config-status').textContent = err.message;
  }
});

$('doc-file').addEventListener('change', async () => {
  const file = $('doc-file').files[0];
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  try {
    await api('/api/documents', { name: file.name, contentBase64: btoa(bin) });
    await loadConfig();
  } catch (err) {
    alert(err.message);
  }
  $('doc-file').value = '';
});

for (const btn of document.querySelectorAll('.tabs [data-kind]')) {
  btn.addEventListener('click', () => {
    logKind = btn.dataset.kind;
    for (const b of document.querySelectorAll('.tabs [data-kind]')) b.setAttribute('aria-pressed', String(b === btn));
    loadLogs();
  });
}
$('logs-refresh-btn').addEventListener('click', loadLogs);

$('reset-memory-btn').addEventListener('click', async () => {
  await api('/api/reset', { memory: true });
  await loadConfig();
});

loadConfig().then(loadLogs).catch((err) => {
  $('chat-error').textContent = 'Cannot load config: ' + err.message;
  $('chat-error').hidden = false;
});

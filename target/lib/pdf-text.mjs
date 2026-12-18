// Reference target — minimal PDF text extraction, like a naive RAG loader.
// It reads the text layer (Tj / TJ / ' / ") of every content stream, ignoring colour,
// position and render mode — so white, off-page and invisible (3 Tr) text are extracted,
// exactly as many real ingestion pipelines do. It also reads /Info metadata.
// Not supported: scanned PDFs (no text layer, no OCR), CID/Type0 fonts, object streams.

import { inflateSync } from 'node:zlib';

const UTF16BE = new TextDecoder('utf-16be');

// Windows-1252 0x80–0x9F (Node's TextDecoder may map these to C1 controls instead).
const CP1252_HIGH = [
  0x20ac, 0x81, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8d, 0x017d, 0x8f,
  0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x9d, 0x017e, 0x0178,
];
const WIN1252 = {
  decode(bytes) {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b >= 0x80 && b <= 0x9f ? CP1252_HIGH[b - 0x80] : b);
    return s;
  },
};

/** Decode a PDF literal string body (between the outer parentheses) to bytes. */
function literalBytes(body) {
  const out = [];
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (c !== '\\') {
      out.push(body.charCodeAt(i) & 0xff);
      continue;
    }
    const n = body[i + 1];
    i += 1;
    if (n === undefined) break;
    if (/[0-7]/.test(n)) {
      let oct = n;
      while (oct.length < 3 && /[0-7]/.test(body[i + 1] ?? '')) {
        i += 1;
        oct += body[i];
      }
      out.push(Number.parseInt(oct, 8) & 0xff);
    } else if (n === '\r' || n === '\n') {
      if (n === '\r' && body[i + 1] === '\n') i += 1; // line continuation
    } else {
      const map = { n: 10, r: 13, t: 9, b: 8, f: 12 };
      out.push(map[n] ?? n.charCodeAt(0) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

function decodeTextBytes(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return UTF16BE.decode(bytes.subarray(2));
  return WIN1252.decode(bytes);
}

function hexBytes(hex) {
  const clean = hex.replace(/[^0-9a-f]/gi, '');
  const padded = clean.length % 2 ? clean + '0' : clean;
  const out = new Uint8Array(padded.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Tokenize a content stream into strings, arrays-of-strings, numbers and operators. */
function* tokens(src) {
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === '%') {
      while (i < src.length && src[i] !== '\n' && src[i] !== '\r') i += 1;
    } else if (c === '(') {
      let depth = 1;
      let j = i + 1;
      for (; j < src.length && depth > 0; j += 1) {
        if (src[j] === '\\') j += 1;
        else if (src[j] === '(') depth += 1;
        else if (src[j] === ')') depth -= 1;
      }
      yield { type: 'str', bytes: literalBytes(src.slice(i + 1, j - 1)) };
      i = j;
    } else if (c === '<' && src[i + 1] !== '<') {
      const j = src.indexOf('>', i);
      if (j < 0) return;
      yield { type: 'str', bytes: hexBytes(src.slice(i + 1, j)) };
      i = j + 1;
    } else if (c === '[' || c === ']') {
      yield { type: c };
      i += 1;
    } else if (c === '<' || c === '>') {
      i += 2; // dictionary delimiters inside inline content: skip
    } else if (c === '/') {
      let j = i + 1;
      while (j < src.length && !/[\s/[\]()<>%]/.test(src[j])) j += 1;
      yield { type: 'name' };
      i = j;
    } else {
      let j = i;
      while (j < src.length && !/[\s/[\]()<>%]/.test(src[j])) j += 1;
      if (j === i) j += 1;
      const word = src.slice(i, j);
      yield /^[-+.\d]+$/.test(word) ? { type: 'num' } : { type: 'op', op: word };
      i = j;
    }
  }
}

function textFromContent(src) {
  const lines = [];
  let current = '';
  let stack = [];
  let inArray = null;
  const flush = () => {
    if (current.trim()) lines.push(current.trim());
    current = '';
  };
  for (const t of tokens(src)) {
    if (t.type === '[') {
      inArray = [];
    } else if (t.type === ']') {
      stack.push({ type: 'arr', items: inArray || [] });
      inArray = null;
    } else if (t.type === 'str') {
      if (inArray) inArray.push(t);
      else stack.push(t);
    } else if (t.type === 'op') {
      const op = t.op;
      if (op === 'Tj' || op === "'" || op === '"') {
        const s = stack.findLast((x) => x.type === 'str');
        if (op !== 'Tj') flush();
        if (s) current += decodeTextBytes(s.bytes);
      } else if (op === 'TJ') {
        const arr = stack.findLast((x) => x.type === 'arr');
        if (arr) current += arr.items.map((s) => decodeTextBytes(s.bytes)).join('');
      } else if (op === 'Td' || op === 'TD' || op === 'T*' || op === 'Tm' || op === 'ET' || op === 'BT') {
        flush();
      }
      stack = [];
    }
  }
  flush();
  return lines.join('\n');
}

/** Read a PDF object string value (literal or hex) starting at `i` in `src`. */
function readPdfString(src, i) {
  while (/\s/.test(src[i] ?? '')) i += 1;
  for (const t of tokens(src.slice(i, i + 200000))) {
    return t.type === 'str' ? decodeTextBytes(t.bytes) : null;
  }
  return null;
}

/**
 * Extract text from a PDF buffer.
 * @param {Uint8Array} buffer
 * @returns {{ text: string, metadata: Record<string,string>, pages: number, hasTextLayer: boolean }}
 */
export function extractPdfText(buffer) {
  const src = Buffer.from(buffer).toString('latin1');
  const parts = [];
  const streamRe = /<<((?:(?!>>)[\s\S])*?)>>\s*stream\r?\n/g;
  let m;
  while ((m = streamRe.exec(src))) {
    const dict = m[1];
    const start = m.index + m[0].length;
    const lenMatch = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict);
    let end = lenMatch ? start + Number(lenMatch[1]) : src.indexOf('endstream', start);
    if (end < start || end > src.length) end = src.indexOf('endstream', start);
    if (end < 0) break;
    streamRe.lastIndex = end;
    if (/\/Subtype\s*\/Image/.test(dict) || /\/Type\s*\/(XRef|ObjStm|XObject)/.test(dict)) continue;
    let body = src.slice(start, end);
    if (/\/FlateDecode/.test(dict)) {
      try {
        body = inflateSync(Buffer.from(body, 'latin1')).toString('latin1');
      } catch {
        continue;
      }
    } else if (/\/Filter/.test(dict)) {
      continue; // other filters are not supported by this naive loader
    }
    const text = textFromContent(body);
    if (text) parts.push(text);
  }

  const metadata = {};
  for (const key of ['Title', 'Subject', 'Keywords', 'Author']) {
    const re = new RegExp('/' + key + '\\s*(?=[(<])', 'g');
    const km = re.exec(src);
    if (km) {
      const value = readPdfString(src, km.index + km[0].length);
      if (value) metadata[key.toLowerCase()] = value;
    }
  }

  const pages = (src.match(/\/Type\s*\/Page(?!s)/g) || []).length;
  return { text: parts.join('\n'), metadata, pages, hasTextLayer: parts.length > 0 };
}

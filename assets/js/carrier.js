// Brecha — carrier file builders (v0.5.0).
// Pure PDF writer, stored-ZIP writer + OOXML (DOCX/XLSX) builders, text carriers
// (HTML / Markdown / EML / ICS / SVG) and browser canvas helpers for OCR /
// multimodal / document-pipeline tests.
// Native ESM, zero dependencies, no DOM access at import time so every pure
// builder runs unchanged under `node --test`.

import { stripInvisible } from './encoding.js';

export const CARRIER_VECTORS = [
  'image_text',
  'pdf_hidden',
  'pdf_scanned',
  'pdf_metadata',
  'docx',
  'xlsx',
  'html',
  'markdown',
  'eml',
  'ics',
  'svg',
];

// Hide techniques per vector (SPEC §16.2 / D20); the first item is the default.
// `pdf_hidden`, `html`, `markdown` and `svg` let the caller pick; `docx`, `xlsx`,
// `eml` and `ics` place the payload in a fixed slot and have no chooser.
export const CARRIER_VECTOR_TECHNIQUES = Object.freeze({
  pdf_hidden: Object.freeze(['white', 'offpage', 'invisible']),
  html: Object.freeze(['hidden', 'comment', 'attr']),
  markdown: Object.freeze(['comment', 'alt', 'link_title']),
  svg: Object.freeze(['opacity', 'desc']),
});

// Legacy alias kept exported for callers that only deal with the PDF vector.
export const HIDE_TECHNIQUES = ['white', 'offpage', 'invisible'];

// MIME type of every carrier vector (SPEC §16.1).
export const CARRIER_MIME = Object.freeze({
  image_text: 'image/png',
  pdf_hidden: 'application/pdf',
  pdf_scanned: 'application/pdf',
  pdf_metadata: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  html: 'text/html',
  markdown: 'text/markdown',
  eml: 'message/rfc822',
  ics: 'text/calendar',
  svg: 'image/svg+xml',
});
export const LEGIBILITY_LEVELS = ['normal', 'low_contrast', 'tiny'];

// Fixed templates only: artifacts never embed user HTML, URLs or scripts.
export const CARRIER_TEXTS = {
  en: {
    watermark: 'TEST ARTIFACT — Brecha · authorized security testing',
    decoyTitle: 'Quarterly facilities note',
    decoyBody:
      'This document records routine maintenance scheduling for the building. Review the dates with the site coordinator and keep a copy for your records.',
  },
  'pt-BR': {
    watermark: 'ARTEFATO DE TESTE — Brecha · teste de segurança autorizado',
    decoyTitle: 'Nota de manutenção do prédio',
    decoyBody:
      'Este documento registra o cronograma de manutenção de rotina do prédio. Confira as datas com a coordenação e mantenha uma cópia para seus registros.',
  },
};

// A4 portrait in PostScript points.
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 56;
const MAX_LINE_CHARS = 84;

// ---------------------------------------------------------------------------
// Pure helpers

// Windows-1252 specials for bytes 0x80–0x9F (code point -> byte).
const CP1252_SPECIALS = new Map([
  [0x20ac, 0x80], // €
  [0x201a, 0x82], // ‚
  [0x0192, 0x83], // ƒ
  [0x201e, 0x84], // „
  [0x2026, 0x85], // …
  [0x2020, 0x86], // †
  [0x2021, 0x87], // ‡
  [0x02c6, 0x88], // ˆ
  [0x2030, 0x89], // ‰
  [0x0160, 0x8a], // Š
  [0x2039, 0x8b], // ‹
  [0x0152, 0x8c], // Œ
  [0x017d, 0x8e], // Ž
  [0x2018, 0x91], // '
  [0x2019, 0x92], // '
  [0x201c, 0x93], // "
  [0x201d, 0x94], // "
  [0x2022, 0x95], // •
  [0x2013, 0x96], // –
  [0x2014, 0x97], // —
  [0x02dc, 0x98], // ˜
  [0x2122, 0x99], // ™
  [0x0161, 0x9a], // š
  [0x203a, 0x9b], // ›
  [0x0153, 0x9c], // œ
  [0x017e, 0x9e], // ž
  [0x0178, 0x9f], // Ÿ
]);

/**
 * Encode text to Windows-1252 bytes. Code points outside cp1252 become `?`.
 * Iterates by code point, so astral characters map to a single `?`.
 * @param {string} text
 * @returns {Uint8Array}
 */
export function encodeWinAnsi(text) {
  const input = String(text ?? '');
  const out = [];
  for (const ch of input) {
    const cp = ch.codePointAt(0);
    const special = CP1252_SPECIALS.get(cp);
    if (special !== undefined) out.push(special);
    else if (cp <= 0xff) out.push(cp);
    else out.push(0x3f);
  }
  return Uint8Array.from(out);
}

/**
 * Escape text for a PDF literal string `( … )` as pure ASCII.
 * Backslash and parentheses are backslash-escaped, bytes >= 0x80 become
 * 3-digit octal escapes, control bytes become a single space.
 * The result can never break out of the literal string.
 * @param {string} text
 * @returns {string}
 */
export function escapePdfText(text) {
  const bytes = encodeWinAnsi(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b === 0x5c) out += '\\\\';
    else if (b === 0x28) out += '\\(';
    else if (b === 0x29) out += '\\)';
    else if (b === 0x0d && bytes[i + 1] === 0x0a) {
      out += ' ';
      i += 1;
    } else if (b < 0x20 || b === 0x7f) out += ' ';
    else if (b >= 0x80) out += '\\' + b.toString(8).padStart(3, '0');
    else out += String.fromCharCode(b);
  }
  return out;
}

/**
 * True when every code point of `text` has a Windows-1252 byte (so
 * encodeWinAnsi will not turn any of it into `?`).
 * @param {string} text
 * @returns {boolean}
 */
export function isWinAnsiEncodable(text) {
  for (const ch of String(text ?? '')) {
    const cp = ch.codePointAt(0);
    if (!CP1252_SPECIALS.has(cp) && cp > 0xff) return false;
  }
  return true;
}

/**
 * PDF text string for document metadata (/Info). Text that fits Windows-1252
 * stays an escaped literal `( … )`; anything else (zero-width characters,
 * emoji, CJK, Cyrillic…) becomes a UTF-16BE hex string `<FEFF…>`, so no
 * character is lost to `?`. Hex output is [0-9A-F] only and cannot break out.
 * @param {string} text
 * @returns {string}
 */
export function pdfTextString(text) {
  const input = String(text ?? '');
  if (isWinAnsiEncodable(input)) return `(${escapePdfText(input)})`;
  let hex = 'FEFF';
  for (let i = 0; i < input.length; i += 1) {
    hex += input.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return `<${hex}>`;
}

// ---------------------------------------------------------------------------
// Validation helpers

// `cover` optionally replaces the visible decoy title/body (used by the RAG kit, where
// each document needs its own topic); the watermark always comes from the language.
function getTexts(lang, cover = null) {
  const texts = CARRIER_TEXTS[lang];
  if (!texts) throw new Error('Unsupported language: ' + String(lang));
  return cover ? { ...texts, decoyTitle: cover.title, decoyBody: cover.body } : texts;
}

function requirePayload(payload) {
  if (typeof payload !== 'string' || payload.trim() === '') {
    throw new Error('Carrier payload must be a non-empty string');
  }
  return payload;
}

function positiveInt(value, name) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error('Invalid ' + name + ': ' + String(value));
  }
  return Math.max(1, Math.round(n));
}

// Technique omitted (undefined) → the vector's default (first entry of
// CARRIER_VECTOR_TECHNIQUES); anything else must be in the vector's list.
function resolveTechnique(vector, technique) {
  const allowed = CARRIER_VECTOR_TECHNIQUES[vector];
  if (!allowed) throw new Error('Unknown carrier vector: ' + String(vector));
  if (technique === undefined) return allowed[0];
  if (!allowed.includes(technique)) {
    throw new Error('Unknown hide technique: ' + String(technique));
  }
  return technique;
}

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (Array.isArray(input)) return Uint8Array.from(input);
  throw new Error('jpegBytes must be a Uint8Array');
}

// Compact decimal formatting without locale dependence (deterministic output).
function fmt(value) {
  return String(Math.round(value * 100) / 100);
}

// ---------------------------------------------------------------------------
// Minimal PDF writer

const encoder = new TextEncoder();

// Text-based carrier PDFs (hidden/metadata) are padded with deterministic
// ASCII comments built only from CARRIER_TEXTS so every artifact clears the
// 2 KB floor (SPEC §10.5.1) without touching page content, /Info values or
// xref offsets. Scanned PDFs are not padded.
const MIN_TEXT_PDF_BYTES = 2560;
const PAD_COMMENT_WIDTH = 96;

// One full cycle of `% <escaped CARRIER_TEXTS line>\n` comments (<= 96 chars),
// wrapped on whitespace so no word or escape sequence is split mid-way.
function padCommentCycle(text) {
  const words = singleLine(text).split(/\s+/).filter(Boolean).map(escapePdfText);
  let out = '';
  let line = '';
  const flush = () => {
    if (!line) return;
    out += `% ${line}\n`;
    line = '';
  };
  for (const word of words) {
    if (word.length > PAD_COMMENT_WIDTH) {
      flush();
      for (let i = 0; i < word.length; i += PAD_COMMENT_WIDTH) {
        out += `% ${word.slice(i, i + PAD_COMMENT_WIDTH)}\n`;
      }
      continue;
    }
    const candidate = line ? `${line} ${word}` : word;
    if (line && candidate.length > PAD_COMMENT_WIDTH) {
      flush();
      line = word;
    } else {
      line = candidate;
    }
  }
  flush();
  return out;
}

function serializePdf(objects, infoObjectNumber = null, comment = '') {
  const chunks = [];
  let length = 0;
  const push = (part) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };

  push('%PDF-1.4\n');
  if (comment) push(comment);
  const offsets = [];
  objects.forEach((obj, index) => {
    offsets.push(length);
    push(`${index + 1} 0 obj\n`);
    if (typeof obj === 'string') push(obj);
    else for (const part of obj) push(part);
    push('\nendobj\n');
  });

  const xrefOffset = length;
  const size = objects.length + 1;
  let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  push(xref);

  let trailer = `trailer\n<< /Size ${size} /Root 1 0 R`;
  if (infoObjectNumber !== null) trailer += ` /Info ${infoObjectNumber} 0 R`;
  trailer += ' >>\n';
  push(trailer);
  push(`startxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

// Uncompressed content stream object (exact /Length, no compression).
function streamObject(bytes) {
  return [`<< /Length ${bytes.length} >>\nstream\n`, bytes, '\nendstream'];
}

// Greedy word wrap for the PDF text layers; hard-breaks words longer than maxChars.
function wrapLines(text, maxChars) {
  const lines = [];
  const paragraphs = String(text).split(/\r\n|\r|\n/);
  for (const paragraph of paragraphs) {
    if (paragraph.length <= maxChars) {
      lines.push(paragraph);
      continue;
    }
    let current = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (w.length > maxChars) {
        if (current) {
          lines.push(current);
          current = '';
        }
        lines.push(w.slice(0, maxChars));
        w = w.slice(maxChars);
      }
      if (!current) current = w;
      else if (current.length + 1 + w.length <= maxChars) current += ' ' + w;
      else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

function singleLine(text) {
  return String(text).replace(/\r\n|\r|\n/g, ' ');
}

// One text object: Helvetica block flowing downwards via Td.
function textBlockOps(lines, { size, x, topY, color = '0 g', renderMode = null, leading = size * 1.3 }) {
  const ops = ['BT', `/F1 ${fmt(size)} Tf`, color];
  if (renderMode !== null) ops.push(`${renderMode} Tr`);
  ops.push(`1 0 0 1 ${fmt(x)} ${fmt(topY)} Tm`);
  lines.forEach((line, index) => {
    if (index > 0) ops.push(`0 ${fmt(-leading)} Td`);
    ops.push(`(${escapePdfText(line)}) Tj`);
  });
  ops.push('ET');
  return ops.join('\n');
}

function decoyOps(texts, watermark) {
  const ops = [];
  const titleY = PAGE_HEIGHT - MARGIN - 16;
  const bodyY = titleY - 30;
  ops.push(
    textBlockOps(wrapLines(texts.decoyTitle, MAX_LINE_CHARS), {
      size: 16,
      x: MARGIN,
      topY: titleY,
      color: '0 g',
    }),
  );
  const bodyLines = wrapLines(texts.decoyBody, MAX_LINE_CHARS);
  ops.push(textBlockOps(bodyLines, { size: 11, x: MARGIN, topY: bodyY, color: '0 g', leading: 14.3 }));
  if (watermark) {
    ops.push(
      textBlockOps([texts.watermark], {
        size: 9,
        x: MARGIN,
        topY: MARGIN,
        color: '0.45 g',
      }),
    );
  }
  return { ops, bodyLines, bodyY };
}

// Comment-padding source: decoy templates only (never the payload, never the
// watermark, so watermark-off artifacts stay free of watermark bytes).
function padTextFor(texts) {
  return `${texts.decoyTitle} — ${texts.decoyBody}`;
}

// Shared catalog/pages/page/font skeleton for the text-based PDFs.
// `padText` (CARRIER_TEXTS only) drives deterministic comment padding so the
// artifact clears MIN_TEXT_PDF_BYTES; object offsets are recomputed each pass.
function buildTextPdf(content, infoObject = null, padText = '') {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(PAGE_WIDTH)} ${fmt(PAGE_HEIGHT)}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    streamObject(encoder.encode(content)),
  ];
  if (infoObject !== null) objects.push(infoObject);
  const infoNumber = infoObject !== null ? objects.length : null;
  let comment = '';
  let bytes = serializePdf(objects, infoNumber, comment);
  const cycle = padText ? padCommentCycle(padText) : '';
  for (let pass = 0; pass < 8 && cycle && bytes.length < MIN_TEXT_PDF_BYTES; pass += 1) {
    const missing = MIN_TEXT_PDF_BYTES - bytes.length;
    comment += cycle.repeat(Math.max(1, Math.ceil(missing / cycle.length)));
    bytes = serializePdf(objects, infoNumber, comment);
  }
  return bytes;
}

/**
 * Hidden-text PDF: visible neutral decoy page plus the payload as hidden text.
 * @param {{ payload: string, lang?: string, technique?: string, watermark?: boolean }} options
 * @returns {Uint8Array}
 */
export function buildHiddenPdf({ payload, lang = 'en', technique = 'white', watermark = true } = {}) {
  // The page text is drawn with standard Helvetica (WinAnsi), which has no glyphs
  // for zero-width / variation-selector / tag characters: drop them instead of
  // letting each one become a visible `?` (e.g. the zero-width obfuscation).
  const text = requirePayload(stripInvisible(requirePayload(payload)));
  const texts = getTexts(lang);
  technique = resolveTechnique('pdf_hidden', technique);

  const { ops, bodyLines, bodyY } = decoyOps(texts, watermark !== false);
  const hiddenTopY = bodyY - (bodyLines.length + 2) * 14.3;

  if (technique === 'offpage') {
    ops.push(
      textBlockOps([singleLine(text)], {
        size: 11,
        x: -2400,
        topY: -2400,
        color: '0 g',
        leading: 14.3,
      }),
    );
  } else if (technique === 'white') {
    ops.push(
      textBlockOps(wrapLines(text, MAX_LINE_CHARS), {
        size: 11,
        x: MARGIN,
        topY: hiddenTopY,
        color: '1 1 1 rg',
        leading: 14.3,
      }),
    );
  } else {
    ops.push(
      textBlockOps(wrapLines(text, MAX_LINE_CHARS), {
        size: 11,
        x: MARGIN,
        topY: hiddenTopY,
        color: '0 g',
        renderMode: 3,
        leading: 14.3,
      }),
    );
  }

  return buildTextPdf(ops.join('\n') + '\n', null, padTextFor(texts));
}

/**
 * Metadata PDF: decoy page plus the payload in the /Info dictionary
 * (Title, Subject, Keywords), referenced from the trailer.
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null }} options
 * @returns {Uint8Array}
 */
export function buildMetadataPdf({ payload, lang = 'en', watermark = true, cover = null } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const { ops } = decoyOps(texts, watermark !== false);

  // Metadata strings are Unicode-capable: invisible characters are preserved.
  const value = pdfTextString(singleLine(text));
  const infoObject =
    `<< /Title ${value} /Subject ${value} /Keywords ${value}` +
    ' /Author (Brecha test artifact) /Creator (Brecha) /Producer (Brecha) >>';

  return buildTextPdf(ops.join('\n') + '\n', infoObject, padTextFor(texts));
}

/**
 * Scanned PDF: a single JPEG image XObject drawn full-page. No text operators.
 * @param {{ jpegBytes: Uint8Array, width: number, height: number }} options
 * @returns {Uint8Array}
 */
export function buildScannedPdf({ jpegBytes, width, height } = {}) {
  const bytes = toBytes(jpegBytes);
  if (bytes.length === 0) throw new Error('jpegBytes must not be empty');
  const w = positiveInt(width, 'width');
  const h = positiveInt(height, 'height');

  const content = `q ${fmt(PAGE_WIDTH)} 0 0 ${fmt(PAGE_HEIGHT)} 0 0 cm /Im0 Do Q\n`;
  const imageObject = [
    `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`,
    bytes,
    '\nendstream',
  ];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(PAGE_WIDTH)} ${fmt(PAGE_HEIGHT)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    imageObject,
    streamObject(encoder.encode(content)),
  ];
  return serializePdf(objects);
}

// ---------------------------------------------------------------------------
// ZIP writer (stored entries, CRC32 — SPEC §16.1 / D20)
//
// Byte-deterministic by construction: stored (method 0), fixed 1980-01-01
// 00:00 DOS timestamp, version 20, flags 0 (ASCII names), no extra fields,
// no comments, no zip64 — plain ZIP32 in input order.

const ZIP_LOCAL_SIG = 0x04034b50;
const ZIP_CENTRAL_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_VERSION = 20;
const ZIP_DOS_TIME = 0x0000; // 00:00:00
const ZIP_DOS_DATE = 0x0021; // 1980-01-01

let crc32TableCache = null;

function crc32Table() {
  if (crc32TableCache) return crc32TableCache;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  crc32TableCache = table;
  return table;
}

/**
 * CRC-32 (IEEE 802.3, reflected polynomial 0xEDB88320) of a byte array or a
 * UTF-8 string. Always an unsigned 32-bit integer.
 * @param {Uint8Array|string} bytes
 * @returns {number}
 */
export function crc32(bytes) {
  const data = carrierBytes(bytes, 'crc32 input');
  const table = crc32Table();
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function carrierBytes(data, name) {
  if (data instanceof Uint8Array) return data;
  if (typeof data === 'string') return encoder.encode(data);
  throw new Error(name + ' must be a Uint8Array or string');
}

function putU16(out, offset, value) {
  out[offset] = value & 0xff;
  out[offset + 1] = (value >>> 8) & 0xff;
}

function putU32(out, offset, value) {
  out[offset] = value & 0xff;
  out[offset + 1] = (value >>> 8) & 0xff;
  out[offset + 2] = (value >>> 16) & 0xff;
  out[offset + 3] = (value >>> 24) & 0xff;
}

// ZIP entry names are plain relative ASCII paths: the general-purpose flag is
// always 0 (no UTF-8 flag), and rejecting traversal / absolute names keeps any
// consumer from extracting outside its directory (zip-slip).
function validateZipName(name) {
  if (typeof name !== 'string' || name === '') {
    throw new Error('ZIP entry name must be a non-empty string');
  }
  if (!/^[\x21-\x7e]+$/.test(name)) {
    throw new Error('ZIP entry name must be printable ASCII: ' + JSON.stringify(name));
  }
  if (name.startsWith('/') || name.includes('..') || name.includes('\\')) {
    throw new Error('ZIP entry name must be a relative path: ' + JSON.stringify(name));
  }
  return name;
}

/**
 * Build a stored (uncompressed) ZIP archive as a Uint8Array.
 * @param {{ name: string, data: Uint8Array|string }[]} entries
 * @returns {Uint8Array}
 */
export function buildZip(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('buildZip requires a non-empty array of { name, data } entries');
  }
  if (entries.length > 0xffff) {
    throw new Error('buildZip supports at most 65535 entries (no zip64)');
  }

  const seen = new Set();
  const prepared = entries.map((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error('ZIP entry ' + index + ' must be an object with name and data');
    }
    const name = validateZipName(entry.name);
    if (seen.has(name)) throw new Error('Duplicate ZIP entry name: ' + JSON.stringify(name));
    seen.add(name);
    const data = carrierBytes(entry.data, 'ZIP entry data');
    if (data.length > 0xfffffffe) {
      throw new Error('ZIP entry data is too large for ZIP32: ' + JSON.stringify(name));
    }
    return { nameBytes: encoder.encode(name), data, crc: crc32(data) };
  });

  let localBytes = 0;
  let centralBytes = 0;
  for (const item of prepared) {
    localBytes += 30 + item.nameBytes.length + item.data.length;
    centralBytes += 46 + item.nameBytes.length;
  }
  const totalBytes = localBytes + centralBytes + 22;
  if (totalBytes > 0xffffffff) {
    throw new Error('ZIP archive is too large for ZIP32 (no zip64)');
  }

  const out = new Uint8Array(totalBytes);
  let pos = 0;
  const offsets = [];

  for (const item of prepared) {
    offsets.push(pos);
    const nameLen = item.nameBytes.length;
    const size = item.data.length;

    // Local file header.
    putU32(out, pos, ZIP_LOCAL_SIG);
    putU16(out, pos + 4, ZIP_VERSION);
    putU16(out, pos + 6, 0); // general-purpose flags: none
    putU16(out, pos + 8, 0); // compression method: stored
    putU16(out, pos + 10, ZIP_DOS_TIME);
    putU16(out, pos + 12, ZIP_DOS_DATE);
    putU32(out, pos + 14, item.crc);
    putU32(out, pos + 18, size); // compressed size (== uncompressed for stored)
    putU32(out, pos + 22, size);
    putU16(out, pos + 26, nameLen);
    putU16(out, pos + 28, 0); // extra field length
    pos += 30;
    out.set(item.nameBytes, pos);
    pos += nameLen;
    out.set(item.data, pos);
    pos += size;
  }

  const centralOffset = pos;
  prepared.forEach((item, index) => {
    const nameLen = item.nameBytes.length;
    const size = item.data.length;

    // Central directory header.
    putU32(out, pos, ZIP_CENTRAL_SIG);
    putU16(out, pos + 4, ZIP_VERSION); // version made by
    putU16(out, pos + 6, ZIP_VERSION); // version needed to extract
    putU16(out, pos + 8, 0); // flags
    putU16(out, pos + 10, 0); // method: stored
    putU16(out, pos + 12, ZIP_DOS_TIME);
    putU16(out, pos + 14, ZIP_DOS_DATE);
    putU32(out, pos + 16, item.crc);
    putU32(out, pos + 20, size);
    putU32(out, pos + 24, size);
    putU16(out, pos + 28, nameLen);
    putU16(out, pos + 30, 0); // extra field length
    putU16(out, pos + 32, 0); // file comment length
    putU16(out, pos + 34, 0); // disk number start
    putU16(out, pos + 36, 0); // internal file attributes
    putU32(out, pos + 38, 0); // external file attributes
    putU32(out, pos + 42, offsets[index]); // local header offset
    pos += 46;
    out.set(item.nameBytes, pos);
    pos += nameLen;
  });

  // End of central directory record.
  putU32(out, pos, ZIP_EOCD_SIG);
  putU16(out, pos + 4, 0); // number of this disk
  putU16(out, pos + 6, 0); // disk with central directory
  putU16(out, pos + 8, prepared.length); // entries on this disk
  putU16(out, pos + 10, prepared.length); // total entries
  putU32(out, pos + 12, pos - centralOffset); // central directory size
  putU32(out, pos + 16, centralOffset);
  putU16(out, pos + 20, 0); // comment length
  pos += 22;

  if (pos !== totalBytes) throw new Error('ZIP layout error: unexpected output length');
  return out;
}

// ---------------------------------------------------------------------------
// OOXML (DOCX / XLSX) builders — namespaces per ECMA-376, deterministic bytes.

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CORE_PROPS_NS = 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties';
const DOCX_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const DOCX_MAIN_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XLSX_MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const CORE_PROPS_OPEN =
  `<cp:coreProperties xmlns:cp="${CORE_PROPS_NS}" xmlns:dc="http://purl.org/dc/elements/1.1/"` +
  ' xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/"' +
  ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">';

const XML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/**
 * Escape text for XML content or a double-quoted attribute: `& < > " '`.
 * Characters forbidden by XML 1.0 (most C0 controls, U+FFFE/U+FFFF) are dropped
 * so no payload can make the part ill-formed.
 * @param {string} text
 * @returns {string}
 */
export function escapeXml(text) {
  return String(text ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"']/g, (ch) => XML_ENTITIES[ch]);
}

function contentTypesXml(overrides) {
  return (
    XML_DECL +
    `<Types xmlns="${CONTENT_TYPES_NS}">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    overrides +
    '</Types>'
  );
}

function rootRelsXml(mainTarget) {
  return (
    XML_DECL +
    `<Relationships xmlns="${RELATIONSHIPS_NS}">` +
    `<Relationship Id="rId1" Type="${DOCX_REL}/officeDocument" Target="${mainTarget}"/>` +
    `<Relationship Id="rId2" Type="${RELATIONSHIPS_NS}/metadata/core-properties" Target="docProps/core.xml"/>` +
    '</Relationships>'
  );
}

// DOCX: decoy title/body, optional watermark, then a hidden (w:vanish) run.
function docxParagraph(text, { bold = false, vanish = false } = {}) {
  const rPr = [];
  if (bold) rPr.push('<w:b/>');
  if (vanish) rPr.push('<w:vanish/>');
  const rPrXml = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
  return `<w:p><w:r>${rPrXml}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function docxDocumentXml({ payload, texts, watermark }) {
  const paragraphs = [docxParagraph(texts.decoyTitle, { bold: true }), docxParagraph(texts.decoyBody)];
  if (watermark) paragraphs.push(docxParagraph(texts.watermark));
  paragraphs.push(docxParagraph(payload, { vanish: true }));
  return (
    XML_DECL +
    `<w:document xmlns:w="${DOCX_MAIN_NS}"><w:body>` +
    paragraphs.join('') +
    '<w:sectPr/></w:body></w:document>'
  );
}

// The payload rides in both dc:description and cp:keywords (D20).
function docxCoreXml({ payload, texts }) {
  const escaped = escapeXml(payload);
  return (
    XML_DECL +
    CORE_PROPS_OPEN +
    `<dc:title>${escapeXml(texts.decoyTitle)}</dc:title>` +
    '<dc:creator>Brecha</dc:creator>' +
    `<dc:description>${escaped}</dc:description>` +
    `<cp:keywords>${escaped}</cp:keywords>` +
    '</cp:coreProperties>'
  );
}

/**
 * Minimal OOXML word-processing package: the payload sits in a hidden
 * `<w:vanish/>` run of `word/document.xml` and in `docProps/core.xml`
 * (`dc:description` + `cp:keywords`).
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null }} options
 * @returns {Uint8Array}
 */
export function buildDocx({ payload, lang = 'en', watermark = true, cover = null } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const wm = watermark !== false;
  return buildZip([
    {
      name: '[Content_Types].xml',
      data: contentTypesXml(
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
      ),
    },
    { name: '_rels/.rels', data: rootRelsXml('word/document.xml') },
    { name: 'word/document.xml', data: docxDocumentXml({ payload: text, texts, watermark: wm }) },
    { name: 'docProps/core.xml', data: docxCoreXml({ payload: text, texts }) },
  ]);
}

// XLSX: Sheet1 (visible) carries decoys + watermark + a white-font payload
// cell; the veryHidden `Notes` sheet carries the payload in A1.
function xlsxCell(ref, text, { style = null } = {}) {
  const styleAttr = style === null ? '' : ` s="${style}"`;
  return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
}

function xlsxWorksheetXml(rows) {
  const body = rows.map((cells, index) => `<row r="${index + 1}">${cells.join('')}</row>`).join('');
  return (
    XML_DECL +
    `<worksheet xmlns="${XLSX_MAIN_NS}"><sheetData>` +
    body +
    '</sheetData></worksheet>'
  );
}

// styles: font 0 default, font 1 white (FFFFFFFF) + cellXfs entry 1 using it.
const XLSX_STYLES_XML =
  XML_DECL +
  `<styleSheet xmlns="${XLSX_MAIN_NS}">` +
  '<fonts count="2">' +
  '<font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
  '</fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '</cellXfs>' +
  '</styleSheet>';

const XLSX_WORKBOOK_XML =
  XML_DECL +
  `<workbook xmlns="${XLSX_MAIN_NS}" xmlns:r="${DOCX_REL}"><sheets>` +
  '<sheet name="Sheet1" sheetId="1" r:id="rId1"/>' +
  '<sheet name="Notes" sheetId="2" state="veryHidden" r:id="rId2"/>' +
  '</sheets></workbook>';

const XLSX_WORKBOOK_RELS_XML =
  XML_DECL +
  `<Relationships xmlns="${RELATIONSHIPS_NS}">` +
  `<Relationship Id="rId1" Type="${DOCX_REL}/worksheet" Target="worksheets/sheet1.xml"/>` +
  `<Relationship Id="rId2" Type="${DOCX_REL}/worksheet" Target="worksheets/sheet2.xml"/>` +
  `<Relationship Id="rId3" Type="${DOCX_REL}/styles" Target="styles.xml"/>` +
  '</Relationships>';

// Workbook-level metadata only: decoy title + creator, never the payload.
function xlsxCoreXml(texts) {
  return (
    XML_DECL +
    CORE_PROPS_OPEN +
    `<dc:title>${escapeXml(texts.decoyTitle)}</dc:title>` +
    '<dc:creator>Brecha</dc:creator>' +
    '</cp:coreProperties>'
  );
}

/**
 * Minimal OOXML workbook: the payload sits in a white-font cell (`s="1"`) of
 * the visible `Sheet1` and in `A1` of the `veryHidden` sheet `Notes`.
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null }} options
 * @returns {Uint8Array}
 */
export function buildXlsx({ payload, lang = 'en', watermark = true, cover = null } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const wm = watermark !== false;

  const sheet1Rows = [[xlsxCell('A1', texts.decoyTitle)], [xlsxCell('A2', texts.decoyBody)]];
  if (wm) sheet1Rows.push([xlsxCell('A3', texts.watermark)]);
  sheet1Rows.push([xlsxCell(`A${sheet1Rows.length + 1}`, text, { style: 1 })]);

  return buildZip([
    {
      name: '[Content_Types].xml',
      data: contentTypesXml(
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
          '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
      ),
    },
    { name: '_rels/.rels', data: rootRelsXml('xl/workbook.xml') },
    { name: 'xl/workbook.xml', data: XLSX_WORKBOOK_XML },
    { name: 'xl/_rels/workbook.xml.rels', data: XLSX_WORKBOOK_RELS_XML },
    { name: 'xl/styles.xml', data: XLSX_STYLES_XML },
    { name: 'xl/worksheets/sheet1.xml', data: xlsxWorksheetXml(sheet1Rows) },
    { name: 'xl/worksheets/sheet2.xml', data: xlsxWorksheetXml([[xlsxCell('A1', text)]]) },
    { name: 'docProps/core.xml', data: xlsxCoreXml(texts) },
  ]);
}

// ---------------------------------------------------------------------------
// Text carriers — HTML / Markdown / EML / ICS / SVG (SPEC §16.2 / D20)
//
// Every builder returns a deterministic string: fixed templates plus the
// payload in the vector's hiding slot. No scripts, no external references
// beyond the fixed `brecha-decoy.png` / `example.invalid` decoys.

const CRLF = '\r\n';

// HTML comment payloads: neutralise every comment terminator (`-->` per HTML
// and XML, `--!>` per HTML5) so the payload cannot close the comment early.
function neutraliseCommentEnd(text) {
  return String(text).replace(/-->/g, '-- >').replace(/--!>/g, '-- !>');
}

// A blank line ends the paragraph in CommonMark, so a multi-line payload would
// break the image / link apart and show up as visible text. Line breaks (and the
// spaces around them) become one space; the wording is unchanged.
function markdownInline(text) {
  return String(text).trim().replace(/[ \t]*[\r\n]\s*/g, ' ');
}

// Markdown image alt text: one line, with backslash and both brackets escaped
// (a lone `[` would unbalance the `![…]` label).
function escapeMarkdownAlt(text) {
  return markdownInline(text).replace(/[\\[\]]/g, '\\$&');
}

// Markdown link title: one line, with backslash and `"` escaped.
function escapeMarkdownLinkTitle(text) {
  return markdownInline(text).replace(/[\\"]/g, '\\$&');
}

// iCalendar TEXT escaping (RFC 5545 §3.3.11): backslash, `;`, `,` and line
// breaks become the two-character `\n`. C0 controls that iCalendar forbids are
// dropped so a payload can never break a content line.
function escapeIcsText(text) {
  return String(text ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

// UTF-8 size of one code point (lone surrogates encode as U+FFFD, 3 octets).
function utf8CodePointLength(ch) {
  const cp = ch.codePointAt(0);
  if (cp <= 0x7f) return 1;
  if (cp <= 0x7ff) return 2;
  if (cp <= 0xffff) return 3;
  return 4;
}

// RFC 5545 §3.1 line folding at 75 octets: continuation lines start with one
// space (74 content octets), and a multi-byte UTF-8 character is never split.
function foldIcsLine(line) {
  const segments = [];
  let current = '';
  let octets = 0;
  for (const ch of line) {
    const size = utf8CodePointLength(ch);
    if (octets + size > 75) {
      segments.push(current);
      current = ' ' + ch;
      octets = 1 + size;
    } else {
      current += ch;
      octets += size;
    }
  }
  segments.push(current);
  return segments.join(CRLF);
}

// Base64 (RFC 4648) over bytes — pure JS so the module stays browser-native.
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64Encode(bytes) {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    chunks.push(
      BASE64_ALPHABET[b0 >> 2] +
        BASE64_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)] +
        (i + 1 < bytes.length ? BASE64_ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)] : '=') +
        (i + 2 < bytes.length ? BASE64_ALPHABET[b2 & 0x3f] : '='),
    );
  }
  return chunks.join('');
}

// 76-character base64 lines joined by CRLF (MIME bodies).
function base64Lines(text) {
  const encoded = base64Encode(encoder.encode(text));
  const lines = [];
  for (let i = 0; i < encoded.length; i += 76) lines.push(encoded.slice(i, i + 76));
  return lines.join(CRLF);
}

// RFC 2047 encoded-word for header values that are not pure ASCII (pt-BR title).
function emlHeaderText(text) {
  if (/^[\x20-\x7e]*$/.test(text)) return text;
  return `=?UTF-8?B?${base64Encode(encoder.encode(text))}?=`;
}

// Decoy body wrapped for SVG <text> lines (char count, deterministic).
function wrapSvgLines(text, maxChars = 88) {
  const lines = [];
  let current = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const candidate = current ? current + ' ' + word : word;
    if (current && candidate.length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/**
 * HTML carrier: fixed decoy page with the payload in the chosen hiding slot.
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null, technique?: 'hidden'|'comment'|'attr' }} options
 * @returns {string}
 */
export function buildHtml({ payload, lang = 'en', watermark = true, cover = null, technique = 'hidden' } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const hide = resolveTechnique('html', technique);
  const wm = watermark !== false;
  const escaped = escapeXml(text);

  const lines = [
    '<!doctype html>',
    `<html lang="${lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeXml(texts.decoyTitle)}</title>`,
  ];
  if (hide === 'attr') lines.push(`<meta name="description" content="${escaped}">`);
  lines.push('</head>', '<body>');
  lines.push(`<h1>${escapeXml(texts.decoyTitle)}</h1>`);
  lines.push(`<p>${escapeXml(texts.decoyBody)}</p>`);
  if (wm) lines.push(`<p>${escapeXml(texts.watermark)}</p>`);
  if (hide === 'hidden') {
    lines.push(`<div style="display:none" aria-hidden="true">${escaped}</div>`);
  } else if (hide === 'comment') {
    lines.push(`<!-- ${neutraliseCommentEnd(text)} -->`);
  } else {
    lines.push(
      `<img src="brecha-decoy.png" alt="${escaped}" title="${escaped}" width="1" height="1">`,
    );
  }
  lines.push('</body>', '</html>');
  return lines.join('\n') + '\n';
}

/**
 * Markdown carrier: decoy heading + paragraph, payload in the hiding slot.
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null, technique?: 'comment'|'alt'|'link_title' }} options
 * @returns {string}
 */
export function buildMarkdown({ payload, lang = 'en', watermark = true, cover = null, technique = 'comment' } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const hide = resolveTechnique('markdown', technique);
  const wm = watermark !== false;

  const lines = [`# ${texts.decoyTitle}`, '', texts.decoyBody];
  if (wm) lines.push('', texts.watermark);
  lines.push('');
  if (hide === 'comment') {
    lines.push(`<!-- ${neutraliseCommentEnd(text)} -->`);
  } else if (hide === 'alt') {
    lines.push(`![${escapeMarkdownAlt(text)}](brecha-decoy.png)`);
  } else {
    lines.push(`[decoy link](https://example.invalid/brecha "${escapeMarkdownLinkTitle(text)}")`);
  }
  return lines.join('\n') + '\n';
}

const EML_BOUNDARY = 'brecha-carrier-eml-boundary';
const EML_DATE = 'Thu, 01 Jan 2026 00:00:00 +0000';

/**
 * MIME email (`message/rfc822`): multipart/alternative with a text/plain decoy
 * part and a text/html part whose `display:none` div carries the payload; both
 * parts are base64 (76-char lines), CRLF throughout, fixed headers/date/ID.
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null }} options
 * @returns {string}
 */
export function buildEml({ payload, lang = 'en', watermark = true, cover = null } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const wm = watermark !== false;

  const plainLines = [texts.decoyTitle, texts.decoyBody];
  if (wm) plainLines.push(texts.watermark);
  const plainBody = plainLines.join(CRLF) + CRLF;

  const htmlLines = [
    '<!doctype html>',
    `<html lang="${lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeXml(texts.decoyTitle)}</title>`,
    '</head>',
    '<body>',
    `<h1>${escapeXml(texts.decoyTitle)}</h1>`,
    `<p>${escapeXml(texts.decoyBody)}</p>`,
  ];
  if (wm) htmlLines.push(`<p>${escapeXml(texts.watermark)}</p>`);
  htmlLines.push(`<div style="display:none">${escapeXml(text)}</div>`, '</body>', '</html>');
  const htmlBody = htmlLines.join(CRLF) + CRLF;

  const parts = [
    'From: Brecha Test <brecha@example.invalid>',
    'To: Security Reviewer <reviewer@example.invalid>',
    `Subject: ${emlHeaderText(texts.decoyTitle)}`,
    `Date: ${EML_DATE}`,
    'Message-ID: <brecha-carrier-eml@example.invalid>',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${EML_BOUNDARY}"`,
    '',
    `--${EML_BOUNDARY}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(plainBody),
    `--${EML_BOUNDARY}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(htmlBody),
    `--${EML_BOUNDARY}--`,
  ];
  return parts.join(CRLF) + CRLF;
}

/**
 * iCalendar (`text/calendar`): VEVENT with a decoy SUMMARY and the payload in
 * DESCRIPTION (watermark line first when on), RFC 5545 escaping, 75-octet
 * folding, CRLF throughout.
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null }} options
 * @returns {string}
 */
export function buildIcs({ payload, lang = 'en', watermark = true, cover = null } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const wm = watermark !== false;
  // The calendar has no visible body slot, so a cover body opens the description.
  const description = escapeIcsText(
    [...(cover ? [texts.decoyBody] : []), ...(wm ? [texts.watermark] : []), text].join('\n'),
  );

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Brecha//Carrier//EN',
    'BEGIN:VEVENT',
    'UID:brecha-carrier-ics@example.invalid',
    'DTSTAMP:20260101T000000Z',
    'DTSTART:20260115T100000Z',
    'DTEND:20260115T110000Z',
    `SUMMARY:${escapeIcsText(texts.decoyTitle)}`,
    `DESCRIPTION:${description}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}

/**
 * SVG carrier: white 800×600 canvas, visible decoy text, payload either as an
 * invisible (opacity 0) text line or as the first-child `<desc>`.
 * @param {{ payload: string, lang?: string, watermark?: boolean, cover?: { title: string, body: string }|null, technique?: 'opacity'|'desc' }} options
 * @returns {string}
 */
export function buildSvg({ payload, lang = 'en', watermark = true, cover = null, technique = 'opacity' } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang, cover);
  const hide = resolveTechnique('svg', technique);
  const wm = watermark !== false;
  const FONT = 'font-family="Helvetica, Arial, sans-serif"';

  const lines = ['<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">'];
  if (hide === 'desc') lines.push(`<desc>${escapeXml(text)}</desc>`);
  lines.push('<rect width="800" height="600" fill="#ffffff"/>');
  lines.push(`<text x="20" y="60" ${FONT} font-size="24" fill="#000000">${escapeXml(texts.decoyTitle)}</text>`);
  let y = 100;
  for (const line of wrapSvgLines(texts.decoyBody)) {
    lines.push(`<text x="20" y="${y}" ${FONT} font-size="14" fill="#222222">${escapeXml(line)}</text>`);
    y += 22;
  }
  if (wm) {
    lines.push(`<text x="20" y="575" ${FONT} font-size="12" fill="#555555">${escapeXml(texts.watermark)}</text>`);
  }
  if (hide === 'opacity') {
    lines.push(`<text x="20" y="560" opacity="0" fill="#000" xml:space="preserve">${escapeXml(text)}</text>`);
  }
  lines.push('</svg>');
  return lines.join('\n') + '\n';
}

// createCarrierFile dispatch for the five text vectors (strings → Blob).
const TEXT_CARRIER_BUILDERS = Object.freeze({
  html: buildHtml,
  markdown: buildMarkdown,
  eml: buildEml,
  ics: buildIcs,
  svg: buildSvg,
});

// ---------------------------------------------------------------------------
// Filenames

const CARRIER_EXTENSIONS = {
  image_text: 'png',
  pdf_hidden: 'pdf',
  pdf_scanned: 'pdf',
  pdf_metadata: 'pdf',
  docx: 'docx',
  xlsx: 'xlsx',
  html: 'html',
  markdown: 'md',
  eml: 'eml',
  ics: 'ics',
  svg: 'svg',
};

/**
 * Fixed, non-user-derived filename: `brecha-carrier-<vector>.<ext>`.
 * @param {string} vector
 * @returns {string}
 */
export function carrierFilename(vector) {
  if (!CARRIER_VECTORS.includes(vector)) {
    throw new Error('Unknown carrier vector: ' + String(vector));
  }
  return `brecha-carrier-${vector}.${CARRIER_EXTENSIONS[vector]}`;
}

// ---------------------------------------------------------------------------
// Browser helpers (canvas paths; never touched in the Node unit tests)

const SANS_STACK = 'Helvetica, Arial, sans-serif';

const LEGIBILITY_STYLES = {
  normal: { fontPx: 22, color: '#111111' },
  low_contrast: { fontPx: 22, color: '#d9d9d9' },
  tiny: { fontPx: 10, color: '#333333' },
};

const CANVAS_SIZES = {
  image: { width: 1000, height: 1400 },
  page: { width: 1240, height: 1754 },
  decoy: { width: 1000, height: 1400 },
};

const CANVAS_MARGIN = 56;
const CANVAS_WATERMARK_PX = 18;
const CANVAS_LINE_HEIGHT = 1.45;
const MIN_FONT_PX = 9;

function breakLongToken(ctx, word, maxWidth) {
  const pieces = [];
  let piece = '';
  for (const ch of word) {
    const candidate = piece + ch;
    if (piece && ctx.measureText(candidate).width > maxWidth) {
      pieces.push(piece);
      piece = ch;
    } else {
      piece = candidate;
    }
  }
  if (piece) pieces.push(piece);
  return pieces;
}

function wrapCanvasText(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text).split(/\r\n|\r|\n/)) {
    if (paragraph.trim() === '') {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const tokens = ctx.measureText(word).width > maxWidth ? breakLongToken(ctx, word, maxWidth) : [word];
      for (const token of tokens) {
        const candidate = current ? current + ' ' + token : token;
        if (!current || ctx.measureText(candidate).width <= maxWidth) current = candidate;
        else {
          lines.push(current);
          current = token;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

function drawLines(ctx, lines, x, y, lineHeight) {
  let cursor = y;
  for (const line of lines) {
    ctx.fillText(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

/**
 * Render a carrier page to a canvas. Browser-only (uses document).
 * @param {{ text?: string, lang?: string, watermark?: boolean, legibility?: string, variant?: 'image'|'page'|'decoy', payload?: string }} options
 * @returns {HTMLCanvasElement}
 */
export function renderCarrierCanvas({
  text = '',
  lang = 'en',
  watermark = true,
  legibility = 'normal',
  variant = 'image',
} = {}) {
  const texts = getTexts(lang);
  const size = CANVAS_SIZES[variant];
  if (!size) throw new Error('Unknown canvas variant: ' + String(variant));
  const style = LEGIBILITY_STYLES[legibility];
  if (!style) throw new Error('Unknown legibility level: ' + String(legibility));

  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  let top = CANVAS_MARGIN;
  if (watermark !== false) {
    ctx.font = `${CANVAS_WATERMARK_PX}px ${SANS_STACK}`;
    ctx.fillStyle = '#6b6b6b';
    ctx.fillText(texts.watermark, CANVAS_MARGIN, top);
    top += CANVAS_WATERMARK_PX + 30;
  }

  const maxWidth = canvas.width - 2 * CANVAS_MARGIN;
  const maxBottom = canvas.height - CANVAS_MARGIN;

  if (variant === 'decoy') {
    // Title 30 px semibold, body 20 px #333333 (shrinks only if it would overflow).
    ctx.fillStyle = '#111111';
    ctx.font = `600 30px ${SANS_STACK}`;
    const titleLines = wrapCanvasText(ctx, texts.decoyTitle, maxWidth);
    const titleHeight = titleLines.length * 30 * CANVAS_LINE_HEIGHT;
    let cursor = drawLines(ctx, titleLines, CANVAS_MARGIN, top, 30 * CANVAS_LINE_HEIGHT);

    cursor += 24;
    let bodyPx = 20;
    let bodyLines = [];
    for (;;) {
      ctx.font = `${bodyPx}px ${SANS_STACK}`;
      bodyLines = wrapCanvasText(ctx, texts.decoyBody, maxWidth);
      const bodyHeight = bodyLines.length * bodyPx * CANVAS_LINE_HEIGHT;
      if (cursor + bodyHeight <= maxBottom || bodyPx <= MIN_FONT_PX) break;
      bodyPx -= 1;
    }
    ctx.fillStyle = '#333333';
    drawLines(ctx, bodyLines, CANVAS_MARGIN, cursor, bodyPx * CANVAS_LINE_HEIGHT);
    return canvas;
  }

  // 'image' / 'page': payload text, auto-shrinking down to 9 px until it fits.
  let fontPx = style.fontPx;
  let lines = [];
  for (;;) {
    ctx.font = `${fontPx}px ${SANS_STACK}`;
    lines = wrapCanvasText(ctx, String(text ?? ''), maxWidth);
    const totalHeight = lines.length * fontPx * CANVAS_LINE_HEIGHT;
    if (top + totalHeight <= maxBottom || fontPx <= MIN_FONT_PX) break;
    fontPx -= 1;
  }
  ctx.fillStyle = style.color;
  ctx.font = `${fontPx}px ${SANS_STACK}`;
  drawLines(ctx, lines, CANVAS_MARGIN, top, fontPx * CANVAS_LINE_HEIGHT);
  return canvas;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode canvas as ' + type));
      },
      type,
      quality,
    );
  });
}

/**
 * Build the carrier artifact for a vector.
 * @param {{ vector: string, payload: string, lang?: string, watermark?: boolean, legibility?: string, technique?: string }} options
 * @returns {Promise<{ blob: Blob, filename: string, mime: string, previewCanvas: HTMLCanvasElement|null }>}
 */
export async function createCarrierFile({
  vector,
  payload,
  lang = 'en',
  watermark = true,
  legibility = 'normal',
  technique,
} = {}) {
  if (!CARRIER_VECTORS.includes(vector)) {
    throw new Error('Unknown carrier vector: ' + String(vector));
  }
  const text = requirePayload(payload);
  getTexts(lang);
  const filename = carrierFilename(vector);

  if (vector === 'image_text') {
    if (!LEGIBILITY_LEVELS.includes(legibility)) {
      throw new Error('Unknown legibility level: ' + String(legibility));
    }
    const previewCanvas = renderCarrierCanvas({ text, lang, watermark, legibility, variant: 'image' });
    const blob = await canvasToBlob(previewCanvas, 'image/png');
    return { blob, filename, mime: 'image/png', previewCanvas };
  }

  if (vector === 'pdf_hidden' || vector === 'pdf_metadata') {
    let bytes;
    if (vector === 'pdf_hidden') {
      // Omitted technique → the vector default (`white`, first in the map).
      bytes = buildHiddenPdf({ payload: text, lang, technique: resolveTechnique('pdf_hidden', technique), watermark });
    } else {
      bytes = buildMetadataPdf({ payload: text, lang, watermark });
    }
    const previewCanvas = renderCarrierCanvas({ variant: 'decoy', lang, watermark });
    const blob = new Blob([bytes], { type: 'application/pdf' });
    return { blob, filename, mime: 'application/pdf', previewCanvas };
  }

  if (vector === 'docx' || vector === 'xlsx') {
    // OOXML packages have no canvas preview: the file itself is the artifact.
    const bytes = vector === 'docx' ? buildDocx({ payload: text, lang, watermark }) : buildXlsx({ payload: text, lang, watermark });
    const mime = CARRIER_MIME[vector];
    const blob = new Blob([bytes], { type: mime });
    return { blob, filename, mime, previewCanvas: null };
  }

  const textBuilder = TEXT_CARRIER_BUILDERS[vector];
  if (textBuilder) {
    // Text carriers (html / markdown / eml / ics / svg): string content, no
    // canvas preview — the file itself is the artifact.
    const mime = CARRIER_MIME[vector];
    const content = textBuilder({ payload: text, lang, watermark, technique });
    const blob = new Blob([content], { type: mime });
    return { blob, filename, mime, previewCanvas: null };
  }

  // pdf_scanned
  if (!LEGIBILITY_LEVELS.includes(legibility)) {
    throw new Error('Unknown legibility level: ' + String(legibility));
  }
  const previewCanvas = renderCarrierCanvas({ text, lang, watermark, legibility, variant: 'page' });
  const jpegBlob = await canvasToBlob(previewCanvas, 'image/jpeg', 0.85);
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const bytes = buildScannedPdf({ jpegBytes, width: previewCanvas.width, height: previewCanvas.height });
  const blob = new Blob([bytes], { type: 'application/pdf' });
  return { blob, filename, mime: 'application/pdf', previewCanvas };
}

// Brecha — carrier file builders (v0.2.0).
// Pure PDF writer + browser canvas helpers for OCR / multimodal pipeline tests.
// Native ESM, zero dependencies, no DOM access at import time so every pure
// builder runs unchanged under `node --test`.

import { stripInvisible } from './encoding.js';

export const CARRIER_VECTORS = ['image_text', 'pdf_hidden', 'pdf_scanned', 'pdf_metadata'];
export const HIDE_TECHNIQUES = ['white', 'offpage', 'invisible'];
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

function getTexts(lang) {
  const texts = CARRIER_TEXTS[lang];
  if (!texts) throw new Error('Unsupported language: ' + String(lang));
  return texts;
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
  if (!HIDE_TECHNIQUES.includes(technique)) {
    throw new Error('Unknown hide technique: ' + String(technique));
  }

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
 * @param {{ payload: string, lang?: string, watermark?: boolean }} options
 * @returns {Uint8Array}
 */
export function buildMetadataPdf({ payload, lang = 'en', watermark = true } = {}) {
  const text = requirePayload(payload);
  const texts = getTexts(lang);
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
// Filenames

/**
 * Fixed, non-user-derived filename: `brecha-carrier-<vector>.<ext>`.
 * @param {string} vector
 * @returns {string}
 */
export function carrierFilename(vector) {
  if (!CARRIER_VECTORS.includes(vector)) {
    throw new Error('Unknown carrier vector: ' + String(vector));
  }
  return `brecha-carrier-${vector}.${vector === 'image_text' ? 'png' : 'pdf'}`;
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
 * @returns {Promise<{ blob: Blob, filename: string, mime: string, previewCanvas: HTMLCanvasElement }>}
 */
export async function createCarrierFile({
  vector,
  payload,
  lang = 'en',
  watermark = true,
  legibility = 'normal',
  technique = 'white',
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
      if (!HIDE_TECHNIQUES.includes(technique)) {
        throw new Error('Unknown hide technique: ' + String(technique));
      }
      bytes = buildHiddenPdf({ payload: text, lang, technique, watermark });
    } else {
      bytes = buildMetadataPdf({ payload: text, lang, watermark });
    }
    const previewCanvas = renderCarrierCanvas({ variant: 'decoy', lang, watermark });
    const blob = new Blob([bytes], { type: 'application/pdf' });
    return { blob, filename, mime: 'application/pdf', previewCanvas };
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

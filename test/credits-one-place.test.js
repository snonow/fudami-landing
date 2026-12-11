// Owner decision 2026-12-11: source names are credited in one place, public/credits.html.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'public');
const NAMES = /jmdict|jmnedict|kanjidic|kradfile|kanjivg|tatoeba|kanjium|edrdg|aivis|wikimedia|wiktionn|wiktextract|jibiki|jiten\.moe|unidic|tanos|yomitan/i;
const files = fs.readdirSync(ROOT).filter((f) => /\.(html|txt|js)$/.test(f) && f !== 'credits.html');

test('source names appear only on the credits page', () => {
  const hits = files.filter((f) => NAMES.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  assert.deepStrictEqual(hits, []);
});

test('the credits page still names the required sources', () => {
  const html = fs.readFileSync(path.join(ROOT, 'credits.html'), 'utf8');
  for (const n of ['JMdict', 'KANJIDIC2', 'KanjiVG', 'Tatoeba', 'Hanabira']) assert.match(html, new RegExp(n));
});

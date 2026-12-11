// Pricing promises: no trial anywhere, Free and Pro side by side, each CTA says what happens after the click.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = process.env.PUBLIC_DIR || path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('no page promises a trial', () => {
  for (const f of ['index.html', 'pricing.html', 'terms.html']) {
    assert.doesNotMatch(read(f), /trial|free for 14 days/i, f);
  }
});

test('pricing: Free (€0) and Pro side by side, one line under each CTA', () => {
  for (const f of ['index.html', 'pricing.html']) {
    const html = read(f);
    assert.match(html, /id="plans"[^>]*>/, f);
    assert.match(html, /grid grid-cols-2[^"]*" id="plans"/, `${f}: two columns, also on a phone`);
    assert.match(html, /&euro;0 /, `${f}: Free shows its price`);
    assert.match(html, /Opens the app\. No account needed/, f);
    assert.match(html, /Opens the Pro page in the app\. Sign in, then pay/, f);
  }
});

test('copy fits monthly and yearly plans, and guests have no time limit', () => {
  for (const f of ['index.html', 'pricing.html']) {
    const html = read(f);
    assert.match(html, /end of the period you paid for/, f);
    assert.doesNotMatch(html, /end of the month|first day/i, f);
    assert.match(html, /No account needed to start\./, f);
  }
  assert.match(read('terms.html'), /monthly or yearly/);
  assert.doesNotMatch(read('terms.html'), /optional monthly subscription/);
  assert.doesNotMatch(read('llms.txt'), /first day/);
});

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const html = fs.readFileSync(`${__dirname}/../public/privacy.html`, 'utf8');

test('privacy states minimum age 15 and that no birthdate, sex or gender is collected', () => {
  assert.match(html, /minimum age to create an account is 15/);
  assert.match(html, /does not collect your birthdate, sex or gender/);
});

test('privacy says hour, response time and exercise mode are used to schedule reviews', () => {
  assert.match(html, /hour of the day, your response time and the exercise mode are used to schedule your reviews/);
});

test('privacy page lists the exposure counts synced with progress (PRIVACY-EXPOSURES-1208)', () => {
  assert.match(html, /last 30 days of these counts travel in the same copy/);
  assert.doesNotMatch(html, /build no profile,/);
});

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const ID = '276c28f6-0000-4000-8000-00000000000a'; // a made-up UUID: the real one lives in the Pages settings
const load = async () => import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(`${__dirname}/../functions/st/[[path]].js`, 'utf8'))}`);
const call = async (fn, method, name, env) => fn({ request: new Request(`https://fudami.net/st/${name}`, { method, body: method === 'POST' ? '{}' : undefined, headers: { 'cf-connecting-ip': '203.0.113.9' } }), env, params: { path: name.split('/') } });

test('without UMAMI_HOST or a valid UMAMI_WEBSITE_ID the door sends nothing anywhere', async () => {
  const { onRequest } = await load();
  global.fetch = () => { throw new Error('must not fetch'); };
  for (const env of [{}, { UMAMI_HOST: 'stats.example.test' }, { UMAMI_WEBSITE_ID: ID }, { UMAMI_HOST: 'stats.example.test', UMAMI_WEBSITE_ID: "x'});alert(1)//", UMAMI_RELAY_KEY: 'k' }, { UMAMI_HOST: 'stats.example.test', UMAMI_WEBSITE_ID: ID }]) {
    for (const name of ['s.js', 'u.js']) assert.strictEqual(await (await call(onRequest, 'GET', name, env)).text(), '');
    assert.strictEqual((await call(onRequest, 'POST', 'api/send', env)).status, 204);
  }
});

test('configured: only the tracker and the beacon are forwarded, with the visitor address and the relay key', async () => {
  const { onRequest } = await load();
  const seen = [];
  global.fetch = async (url, init) => { seen.push([url, init.method, init.headers['x-visitor-ip'], Object.keys(init.headers).sort().join()]); return new Response('ok', { status: 202, headers: { 'set-cookie': 'a=b', 'x-relay-key': 'echo' } }); };
  const env = { UMAMI_HOST: 'stats.example.test', UMAMI_WEBSITE_ID: ID, UMAMI_RELAY_KEY: 'relay-secret-9' };
  const req = (method, name) => new Request(`https://fudami.net/st/${name}`, { method, body: method === 'POST' ? '{}' : undefined, headers: { 'cf-connecting-ip': '203.0.113.9', cookie: 'sid=1', authorization: 'Bearer x', 'x-forwarded-for': '6.6.6.6', 'x-visitor-ip': '6.6.6.6' } });
  const answers = [await onRequest({ request: req('GET', 'u.js'), env, params: { path: ['u.js'] } }), await onRequest({ request: req('POST', 'api/send'), env, params: { path: ['api', 'send'] } })];
  assert.deepStrictEqual(answers.map((r) => r.status), [202, 202]);
  assert.deepStrictEqual(seen, [
    ['https://stats.example.test/script.js', 'GET', '203.0.113.9', 'content-type,user-agent,x-relay-key,x-visitor-ip'],
    ['https://stats.example.test/api/send', 'POST', '203.0.113.9', 'content-type,user-agent,x-relay-key,x-visitor-ip'], // no cookie, no auth, a forged x-visitor-ip is overwritten
  ]);
  for (const r of answers) assert.ok(![...r.headers.keys()].some((k) => /cookie|relay/i.test(k)) && !JSON.stringify([...r.headers]).includes('relay-secret'), 'nothing from upstream or the secret comes back');
  assert.strictEqual((await call(onRequest, 'GET', 'api/send', env)).status, 404); // wrong method
  assert.ok(!/console\./.test(fs.readFileSync(`${__dirname}/../functions/st/[[path]].js`, 'utf8')), 'the door logs nothing');
  assert.strictEqual((await call(onRequest, 'GET', 'api/websites', env)).status, 404); // nothing else is reachable
  const bulk = new Request('https://fudami.net/st/api/send', { method: 'POST', headers: { 'content-length': '9000' }, body: 'x'.repeat(9000) });
  assert.strictEqual((await onRequest({ request: bulk, env, params: { path: ['api', 'send'] } })).status, 413); // no bulk through the open door
  assert.strictEqual(seen.length, 2);
});

test('the bootstrap adds Umami\'s tag with this site\'s id, through our own origin, cookieless settings on', async () => {
  const { onRequest } = await load();
  const js = await (await call(onRequest, 'GET', 's.js', { UMAMI_HOST: 'stats.example.test', UMAMI_WEBSITE_ID: ID, UMAMI_RELAY_KEY: 'k' })).text();
  const added = [];
  new Function('document', 'location', js)({ createElement: () => ({ dataset: {} }), head: { appendChild: (s) => added.push(s) } }, { hostname: 'fudami.net', origin: 'https://fudami.net' });
  const [s] = added;
  assert.deepStrictEqual([s.defer, s.src, s.dataset.websiteId, s.dataset.hostUrl, s.dataset.domains, s.dataset.doNotTrack, s.dataset.beforeSend],
    [true, '/st/u.js', ID, 'https://fudami.net/st', 'fudami.net', 'true', 'fdUtm']);
  assert.deepStrictEqual(globalThis.fdUtm('event', {url: 'https://fudami.net/?utm_source=instagram&q=secret&utm_medium=bio', referrer: 'https://t.co/x?s=20'}), {url: 'https://fudami.net/?utm_source=instagram&utm_medium=bio', referrer: 'https://t.co/x'}, 'campaign tags kept, everything else dropped');
  assert.ok(!js.includes('stats.example.test'), 'the stats host never reaches the browser');
});

test('the loader runs on the production host only, off for Do Not Track and GPC, no external host', () => {
  const src = fs.readFileSync(`${__dirname}/../public/shared.js`, 'utf8');
  const block = src.match(/if \(location\.hostname === 'fudami\.net'[\s\S]*?\n\}\n/)[0];
  const run = (hostname, nav) => {
    const added = [];
    new Function('location', 'navigator', 'document', block)({ hostname }, nav, { createElement: () => ({}), head: { appendChild: (s) => added.push(s) } });
    return added;
  };
  const [s] = run('fudami.net', {});
  assert.deepStrictEqual([s.defer, s.src], [true, '/st/s.js']);
  assert.strictEqual(run('x.pages.dev', {}).length, 0);
  assert.strictEqual(run('fudami.net', { doNotTrack: '1' }).length, 0);
  assert.strictEqual(run('fudami.net', { globalPrivacyControl: true }).length, 0);
  assert.strictEqual(run('fudami.net', { webdriver: true }).length, 0); // automated: our own tests
  assert.ok(!/https?:\/\//.test(block), 'the CSP stays untouched: no external host in the loader');
});

test('the privacy page has a button that switches the statistics off with Umami\'s own opt-out key, and back on', () => {
  const block = fs.readFileSync(`${__dirname}/../public/shared.js`, 'utf8').split('// Statistics switch')[1].replace(/^.*\n/, '');
  const store = {};
  const button = { textContent: '', click: null, addEventListener(_, f) { this.click = f; } };
  let ready;
  new Function('document', 'localStorage', block)(
    { addEventListener: (_, f) => { ready = f; }, getElementById: (id) => (id === 'stats-switch' ? button : null) },
    { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
  );
  ready();
  assert.match(button.textContent, /^Switch the statistics off/);
  button.click();
  assert.strictEqual(store['umami.disabled'], '1');
  assert.match(button.textContent, /off in this browser/);
  button.click();
  assert.strictEqual(store['umami.disabled'], undefined);
  assert.ok(fs.readFileSync(`${__dirname}/../public/privacy.html`, 'utf8').includes('id="stats-switch"'));
});

test('the CSP names no third-party script, style or font host: the privacy page says the browser never contacts one', () => {
  const csp = fs.readFileSync(`${__dirname}/../public/_headers`, 'utf8').match(/Content-Security-Policy: (.*)/)[1];
  for (const directive of ['script-src', 'style-src', 'font-src']) assert.ok(!new RegExp(`${directive}[^;]*https://`).test(csp), directive);
  assert.match(csp, /connect-src 'self';/);
  assert.match(csp, /img-src 'self' data:;/);
});

test('privacy describes Umami alone for dictionary analytics, and no content key or Turnstile', () => {
  const html = fs.readFileSync(`${__dirname}/../public/privacy.html`, 'utf8');
  assert.match(html, /dictionary uses only the self-hosted Umami/);
  assert.doesNotMatch(html, /content key|Turnstile/i);   // content is public files since 2026-11-20
  assert.doesNotMatch(html, /unless you accept in the banner|Only if you accept|Dictionary audience statistics \(anonymous counts|Cookie settings|fudami-consent/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './dist/server/index.js';

const base = 'https://ledger.example';
const env = {
  LEDGER_USER: 'test-user',
  LEDGER_PASSWORD: 'short',
  LEDGER_SESSION_KEY: 'independent-test-session-key-123456789',
};
const fetch = (path, options, bindings = env) => worker.fetch(new Request(base + path, options), bindings);
const post = (path, values, headers = {}) => fetch(path, {
  method: 'POST',
  headers: { Origin: base, ...headers },
  body: new URLSearchParams(values),
});

test('requires credentials on every ledger route and fails closed without configuration', async () => {
  assert.equal((await fetch('/', {}, {})).status, 503);
  assert.equal((await fetch('/', {}, { ...env, LEDGER_PASSWORD: '' })).status, 503);
  assert.equal((await fetch('/')).headers.get('Location'), '/login');
  assert.equal((await fetch('/app.js')).status, 401);
  assert.equal((await fetch('/styles.css', { method: 'HEAD' })).status, 401);
  assert.equal((await fetch('/.openai/hosting.json')).status, 404);
  const login = await fetch('/login');
  assert.equal(login.status, 200);
  assert.match(await login.text(), /autocomplete="current-password"/);
  assert.match(login.headers.get('Cache-Control'), /no-store/);
  assert.equal(login.headers.get('Referrer-Policy'), 'same-origin');
});

test('rejects invalid credentials, oversized forms, and cross-origin posts', async () => {
  const response = await post('/login', { username: env.LEDGER_USER, password: 'wrong' });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('Set-Cookie'), null);
  assert.equal((await post('/login', { username: 'a'.repeat(5000) })).status, 401);
  assert.equal((await post('/login', { username: env.LEDGER_USER, password: env.LEDGER_PASSWORD }, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await fetch('/logout')).status, 405);
});

test('issues a secure session for valid credentials and rejects a forged cookie', async () => {
  const response = await post('/login', { username: env.LEDGER_USER, password: env.LEDGER_PASSWORD });
  assert.equal(response.status, 303);
  const cookie = response.headers.get('Set-Cookie');
  assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/);
  const token = cookie.split(';')[0];
  const successful = await fetch('/', { headers: { Cookie: token } });
  assert.equal(successful.status, 200);
  assert.match(await successful.text(), /<title>Project Ledger<\/title>/);
  const source = await fetch('/app.js', { headers: { Cookie: token } });
  assert.equal(source.status, 200);
  const script = await source.text();
  assert.match(script, /My project/);
  assert.match(script, /name: 'My project', currency: 'INR', sections: \[\]/);
  const malformed = token.replace(/\.[a-zA-Z0-9_-]+$/, '.' + 'A'.repeat(43));
  assert.equal((await fetch('/', { headers: { Cookie: malformed } })).headers.get('Location'), '/login');
  assert.equal((await fetch('/', { headers: { Cookie: token } }, { ...env, LEDGER_SESSION_KEY: 'rotated-verify-key-12345678901234567890' })).headers.get('Location'), '/login');
  const signout = await post('/logout', {}, { Cookie: token });
  assert.match(signout.headers.get('Set-Cookie'), /^__Host-ledger_session=; Path=\/; Max-Age=0/);
});

test('rejects a correctly signed session after expiry', async () => {
  const originalNow = Date.now;
  const created = await post('/login', { username: env.LEDGER_USER, password: env.LEDGER_PASSWORD });
  const token = created.headers.get('Set-Cookie').split(';')[0];
  Date.now = () => originalNow() + 9 * 60 * 60 * 1000;
  try {
    assert.equal((await fetch('/', { headers: { Cookie: token } })).headers.get('Location'), '/login');
  } finally {
    Date.now = originalNow;
  }
});

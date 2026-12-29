import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './dist/server/index.js';
import { readLedger, SaveConflict, writeLedger } from './cloud.js';

const env = {
  SUPABASE_URL: 'https://ledger-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
};
const request = (path, options, bindings = env) => worker.fetch(new Request('https://ledger.example' + path, options), bindings);

test('serves only the public configuration and bundles with a limited connection policy', async () => {
  const config = await request('/config.json', {}, { ...env, LEDGER_PASSWORD: 'unused' });
  assert.deepEqual(await config.json(), { url: env.SUPABASE_URL, key: env.SUPABASE_PUBLISHABLE_KEY, signupEnabled: false });
  assert.match(config.headers.get('Content-Security-Policy'), /connect-src 'self' https:\/\/ledger-test\.supabase\.co/);
  assert.match(config.headers.get('Cache-Control'), /no-store/);
  for (const path of ['/', '/login', '/login.js', '/app.js', '/cloud.js', '/styles.css']) {
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).length > 0);
  }
  const login = await request('/login');
  assert.match(await login.text(), /name="email"/);
});

test('refuses legacy sign-in, unconfigured hosting and secret configuration values', async () => {
  assert.equal((await request('/login', { method: 'POST' })).status, 405);
  assert.equal((await request('/logout')).status, 404);
  assert.equal((await request('/.env')).status, 404);
  assert.equal((await request('/', {}, {})).status, 503);
  assert.equal((await request('/config.json', {}, { ...env, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fixture' })).status, 503);
  assert.equal((await request('/', {}, { ...env, SUPABASE_URL: 'https://example.org/path' })).status, 503);
});

function fakeTable(result) {
  const calls = [];
  const query = {};
  for (const method of ['from', 'insert', 'update', 'select', 'eq']) {
    query[method] = (...args) => { calls.push([method, ...args]); return query; };
  }
  query.maybeSingle = async () => result;
  return { calls, query };
}

test('creates a document once and writes subsequent changes against the expected revision', async () => {
  const document = { activeProject: 'abc', projects: [{ id: 'abc' }] };
  const create = fakeTable({ data: { revision: 1 } });
  assert.equal(await writeLedger(create.query, null, document), 1);
  assert.deepEqual(create.calls, [['from', 'ledger_documents'], ['insert', { document }], ['select', 'revision']]);
  const update = fakeTable({ data: { revision: 4 } });
  assert.equal(await writeLedger(update.query, 3, document), 4);
  assert.deepEqual(update.calls, [
    ['from', 'ledger_documents'], ['update', { revision: 4, document }], ['eq', 'revision', 3], ['select', 'revision'],
  ]);
  const read = fakeTable({ data: { revision: 4, document } });
  assert.deepEqual(await readLedger(read.query), { revision: 4, document });
});

test('reports duplicate imports and stale edits as conflicts', async () => {
  const stale = fakeTable({ data: null, error: null });
  await assert.rejects(() => writeLedger(stale.query, 3, {}), SaveConflict);
  const duplicate = fakeTable({ data: null, error: { code: '23505' } });
  await assert.rejects(() => writeLedger(duplicate.query, null, {}), SaveConflict);
});

test('serves signup only when it is enabled for this deployment', async () => {
  const disabled = await request('/signup');
  assert.equal(disabled.status, 303);
  assert.equal(disabled.headers.get('Location'), '/login');
  const enabled = { ...env, LEDGER_SIGNUP_ENABLED: 'true' };
  assert.equal((await (await request('/config.json', {}, enabled)).json()).signupEnabled, true);
  const page = await request('/signup', {}, enabled);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /\/login\.js/);
});

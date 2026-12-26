const encoder = new TextEncoder();
const sessionCookie = '__Host-ledger_session';
const sessionDuration = 8 * 60 * 60;
const protectedPaths = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);

function send(body, status, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'Content-Type': 'text/plain; charset=utf-8',
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      ...headers,
    },
  });
}

function cookie(token, lifetime) {
  return `${sessionCookie}=${token}; Path=/; Max-Age=${lifetime}; HttpOnly; Secure; SameSite=Lax`;
}

function redirect(location, setCookie) {
  return send(null, 303, { Location: location, ...(setCookie ? { 'Set-Cookie': setCookie } : {}) });
}

async function signingKey(env) {
  return crypto.subtle.importKey('raw', encoder.encode(env.LEDGER_SESSION_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function matchesLogin(key, username, password, env) {
  const encodeLogin = (user, pass) => encoder.encode(JSON.stringify(['login', user, pass]));
  const expected = await crypto.subtle.sign('HMAC', key, encodeLogin(env.LEDGER_USER, env.LEDGER_PASSWORD));
  return crypto.subtle.verify('HMAC', key, expected, encodeLogin(username, password));
}

async function signSession(key) {
  const expiry = Math.floor(Date.now() / 1000) + sessionDuration;
  const payload = `${expiry}.${crypto.randomUUID()}`;
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode('session:' + payload));
  return payload + '.' + btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/[+/=]/g, (symbol) => ({ '+': '-', '/': '_', '=': '' })[symbol]);
}

async function signedIn(request, key) {
  const token = request.headers.get('Cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(sessionCookie + '='))?.slice(sessionCookie.length + 1);
  if (!token || !/^\d{10,12}\.[a-f\d-]{36}\.[a-zA-Z\d_-]{43}$/.test(token)) return false;
  const [expiry, nonce, encoded] = token.split('.');
  if (Number(expiry) <= Date.now() / 1000) return false;
  const signature = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/') + '='), (character) => character.charCodeAt(0));
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(`session:${expiry}.${nonce}`));
}

async function formValues(request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded' || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) return new URLSearchParams(body + decoder.decode());
    bytes += value.byteLength;
    if (bytes > 4096) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}

function loginPage(head, failed = false) {
  const html = assets['login.html'].replace('<!-- SIGN_IN_ERROR -->', failed ? '<p class="error" role="alert">The user ID or password was incorrect.</p>' : '');
  return send(head ? null : html, failed ? 401 : 200, { 'Content-Type': 'text/html; charset=utf-8' });
}

export default {
  async fetch(request, env) {
    const { origin, pathname } = new URL(request.url);
    const head = request.method === 'HEAD';
    const read = request.method === 'GET' || head;
    const post = request.method === 'POST';
    if (!protectedPaths.has(pathname) && pathname !== '/login' && pathname !== '/logout') {
      return send(head ? null : 'Page not found.', 404);
    }
    if (!env.LEDGER_USER || (env.LEDGER_PASSWORD?.length ?? 0) < 16 || (env.LEDGER_SESSION_KEY?.length ?? 0) < 32) {
      return send(head ? null : 'Ledger sign-in is being configured.', 503);
    }
    if (post && request.headers.get('Origin') !== origin) return send('Forbidden.', 403);
    if (pathname === '/logout' && post) return redirect('/login', cookie('', 0));
    const key = await signingKey(env);
    if (pathname === '/login') {
      if (read) return await signedIn(request, key) ? redirect('/') : loginPage(head);
      if (post) {
        const form = await formValues(request);
        const username = form?.get('username');
        const password = form?.get('password');
        if (!username || !password || username.length > 100 || password.length > 200) return loginPage(false, true);
        if (!(await matchesLogin(key, username, password, env))) return loginPage(false, true);
        return redirect('/', cookie(await signSession(key), sessionDuration));
      }
    }
    const asset = protectedPaths.get(pathname);
    if (!asset || !read) return send('Method not allowed.', 405, { Allow: pathname === '/login' ? 'GET, HEAD, POST' : pathname === '/logout' ? 'POST' : 'GET, HEAD' });
    if (!(await signedIn(request, key))) {
      return pathname === '/' ? redirect('/login') : send(head ? null : 'Sign in required.', 401);
    }
    const [name, contentType] = asset;
    return send(head ? null : assets[name], 200, { 'Content-Type': contentType });
  },
};

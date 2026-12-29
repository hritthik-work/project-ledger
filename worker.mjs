const routes = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/signup', ['login.html', 'text/html; charset=utf-8']],
  ['/login', ['login.html', 'text/html; charset=utf-8']],
  ['/cloud.js', ['cloud.js', 'text/javascript; charset=utf-8']],
  ['/login.js', ['login.js', 'text/javascript; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);

function configuration(env) {
  try {
    const url = new URL(env.SUPABASE_URL);
    if (url.protocol === 'https:' && url.href === url.origin + '/' &&
        /^sb_publishable_[a-zA-Z0-9_-]+$/.test(env.SUPABASE_PUBLISHABLE_KEY)) {
      return { url: url.origin, key: env.SUPABASE_PUBLISHABLE_KEY, signupEnabled: env.LEDGER_SIGNUP_ENABLED === 'true' };
    }
  } catch {
    // A deployment without valid public configuration cannot serve the app.
  }
  return null;
}

function send(body, status, contentType, origin = "'none'", extra = {}) {
  return new Response(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ${origin}; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
      'Content-Type': contentType || 'text/plain; charset=utf-8',
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extra,
    },
  });
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    const head = request.method === 'HEAD';
    if (!routes.has(pathname) && pathname !== '/config.json') {
      return send(head ? null : 'Page not found.', 404);
    }
    if (request.method !== 'GET' && !head) {
      return send('Method not allowed.', 405, undefined, undefined, { Allow: 'GET, HEAD' });
    }
    const config = configuration(env);
    if (!config) return send(head ? null : 'Ledger connection is being configured.', 503);
    if (pathname === '/signup' && !config.signupEnabled) {
      return send(null, 303, undefined, config.url, { Location: '/login' });
    }
    if (pathname === '/config.json') {
      return send(head ? null : JSON.stringify(config), 200, 'application/json; charset=utf-8', config.url);
    }
    const [name, contentType] = routes.get(pathname);
    return send(head ? null : assets[name], 200, contentType, config.url);
  },
};

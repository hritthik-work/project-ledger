import { getClient, getConfig, hasAccess } from './cloud.js';

const form = document.querySelector('form');
const button = form.querySelector('button');
const message = document.querySelector('#login-message');
const status = document.querySelector('#auth-status');
const switchMode = document.querySelector('.auth-link');
const modeLink = switchMode.querySelector('a');
const signup = location.pathname === '/signup';
let client;

function showError(text) {
  message.textContent = text;
  message.hidden = false;
}

function showStatus(text) {
  status.textContent = text;
  status.hidden = false;
}

function signupError(error) {
  if (error.code === 'weak_password') return 'Choose a stronger password and try again.';
  if (error.status === 429) return 'Too many signup attempts. Wait a few minutes and try again.';
  if (error.code === 'email_address_not_authorized' || error.code === 'signup_disabled') {
    return 'Self-service signup is unavailable for this address. Ask the ledger administrator to create your account.';
  }
  return 'Could not create the account. Try again or contact the ledger administrator.';
}

if (signup) {
  document.title = 'Create an account | Project Ledger';
  document.querySelector('#auth-title').textContent = 'Create an account';
  form.elements.password.autocomplete = 'new-password';
  form.elements.password.minLength = 8;
  button.textContent = 'Create account';
  modeLink.href = '/login';
  modeLink.textContent = 'Back to sign in';
  switchMode.hidden = false;
  showStatus('Confirm your email to create your account. A ledger administrator approves access.');
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  message.hidden = true;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  try {
    if (signup) {
      const { data, error } = await client.auth.signUp({
        email, password,
        options: { emailRedirectTo: new URL('/login?confirmed=1', location.origin).href },
      });
      if (error) throw new Error(signupError(error));
      if (data.session) await client.auth.signOut({ scope: 'local' });
      form.hidden = true;
      showStatus(data.session
        ? 'Your account is ready. Ask the ledger administrator to approve your access.'
        : 'If this address can be registered, you’ll receive a confirmation email. After confirming, ask the ledger administrator to approve your access.');
      return;
    }
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error('Could not sign in. Check your email and password and try again.');
    if (!await hasAccess(client)) {
      await client.auth.signOut({ scope: 'local' });
      throw new Error('This account is awaiting ledger access. Ask the ledger administrator to approve it.');
    }
    location.replace('/');
  } catch (error) {
    showError(error.message);
  } finally {
    form.elements.password.value = '';
    button.disabled = false;
  }
});

try {
  const callback = new URL(location.href);
  if (!signup && callback.searchParams.has('confirmed')) {
    const failed = new URLSearchParams(callback.hash.slice(1)).has('error')
      || callback.searchParams.has('error');
    history.replaceState(null, '', '/login');
    if (failed) showError('The confirmation link did not work. Try again or contact the ledger administrator.');
    else showStatus('Sign in with the password you chose. A ledger administrator must approve your access.');
  }
  const { signupEnabled } = await getConfig();
  if (signup && !signupEnabled) location.replace('/login');
  else {
    if (signupEnabled) switchMode.hidden = false;
    client = await getClient();
    const { data: { session } } = await client.auth.getSession();
    if (session && await hasAccess(client)) location.replace('/');
    else if (session) await client.auth.signOut({ scope: 'local' });
    button.disabled = false;
  }
} catch {
  showError('The ledger connection is unavailable. Reload to try again.');
}

import { getClient, hasAccess } from './cloud.js';

const form = document.querySelector('form');
const button = form.querySelector('button');
const message = document.querySelector('#login-message');
let client;

function showError(text) {
  message.textContent = text;
  message.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  message.hidden = true;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  try {
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error('Could not sign in. Check your email and password and try again.');
    if (!await hasAccess(client)) {
      await client.auth.signOut({ scope: 'local' });
      throw new Error('This account has not been given access to the ledger.');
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
  client = await getClient();
  const { data: { session } } = await client.auth.getSession();
  if (session && await hasAccess(client)) location.replace('/');
  else if (session) await client.auth.signOut({ scope: 'local' });
  button.disabled = false;
} catch {
  showError('The ledger connection is unavailable. Reload to try again.');
}

import { createClient } from '@supabase/supabase-js';

let connection;

let configuration;

export function getConfig() {
  return configuration ??= fetch('/config.json').then((response) => {
    if (!response.ok) throw new Error('The ledger connection is unavailable.');
    return response.json();
  });
}

async function connect() {
  const { url, key } = await getConfig();
  return createClient(url, key, { auth: { detectSessionInUrl: false } });
}

export function getClient() {
  return connection ??= connect();
}

export async function hasAccess(client) {
  const { data, error } = await client.rpc('ledger_has_access');
  if (error) throw new Error('Could not check your ledger access. Try again.');
  return data === true;
}

export class SaveConflict extends Error {
  constructor() {
    super('Another device changed the ledger. Review the latest version and try again.');
  }
}

export async function readLedger(client) {
  const { data, error } = await client.from('ledger_documents')
    .select('document,revision').maybeSingle();
  if (error) throw new Error('Could not load the ledger. Check your connection and try again.');
  return data;
}

export async function writeLedger(client, revision, document) {
  const table = client.from('ledger_documents');
  const write = revision === null
    ? table.insert({ document })
    : table.update({ revision: revision + 1, document }).eq('revision', revision);
  const { data, error } = await write.select('revision').maybeSingle();
  if (error?.code === '23505' || (!error && !data)) throw new SaveConflict();
  if (error) throw new Error('Could not save the ledger. Check your connection and try again.');
  return data.revision;
}

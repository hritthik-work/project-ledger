# Supabase integration

The first release moves login and storage to Supabase while retaining the existing ledger views and calculations. The public app uses the project URL and publishable key. Supabase Auth handles password sign-in and session refresh. Row-level security checks the authenticated account against a private allowlist and gives it access only to its own document. Sign-ups and account administration stay in the Supabase dashboard.

See [Database architecture](docs/DATABASE_ARCHITECTURE.md) for tables, ownership, and the save flow.

## Data and rollout

1. Apply the development migration. Add a confirmed email user in Supabase Authentication and disable public sign-ups. Approve the user before testing the app.
2. Configure the dev app using `.env.example`. Save a payment in one browser, then sign into a second browser and verify the same payment and balance. Try a concurrent edit and verify that the later save reports the conflict.
3. Keep current production in service during review. Before moving it to Supabase, provision a separate production project or designate a clean project for production. Approve the real account and use the production project's URL and publishable key.
4. After publishing the reviewed build, open the original URL on the browser where you saved your entries. If the cloud ledger is empty, the app offers **Import from this browser**. The browser copy remains available. The import is one-time and can only create the initial cloud document. Review records from additional devices separately to avoid duplicates.

The schema stores one versioned JSON document per approved account. This keeps the first rollout compatible with existing browser data and makes a change atomic, including payments moved between sections. A save compares the revision it started from and reports a conflict if a newer version exists. The app reloads cloud data when reopened or when focus returns. Saves require a connection. If shared editing, per-project permissions, or SQL reporting become requirements, migrate the document into relational tables before adding those features.

## Approve the account

Use the SQL editor as a project administrator after creating your confirmed Auth user. Replace the example email.

```sql
insert into ledger_private.ledger_owners (user_id)
select id from auth.users
where lower(email) = lower('you@example.com')
  and email_confirmed_at is not null
  and not is_anonymous
on conflict do nothing;
```

For local development, copy `.env.example` to `.env`, set the two values, run `npm ci`, then run `npm run dev` and open `http://127.0.0.1:3001`. In Sites, configure the same two variable names for the appropriate environment. Admin or service-role keys belong in neither the app nor its workflow.

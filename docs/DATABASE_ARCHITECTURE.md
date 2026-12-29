# Database architecture

The Supabase-backed development app uses email and password with Supabase Auth. Supabase manages accounts and sessions. The ledger adds an access list and a table for user data.

## Tables and relationships

| Table | Important columns | Purpose |
| --- | --- | --- |
| `auth.users` | `id` (UUID primary key), email and confirmation state | Supabase-managed identity. The app signs in through Supabase Auth. |
| `ledger_private.ledger_owners` | `user_id` (UUID primary key and foreign key to `auth.users.id`) | An entry approves that account to use the app. |
| `public.ledger_documents` | `owner_id` (UUID primary key and foreign key to `auth.users.id`), `revision` (integer), `document` (JSONB) | Holds one saved ledger per user. The first successful save creates the row. |

```mermaid
erDiagram
    AUTH_USERS ||--o| LEDGER_OWNERS : "is approved through"
    AUTH_USERS ||--o| LEDGER_DOCUMENTS : "owns"
```

Projects, sections, payments, notes, and tasks are nested in `document`. The current schema stores them together so actions such as moving a payment between sections can be saved atomically.

```text
document
  activeProject
  projects[]
    id, name, currency
    sections[]
      id, name, agreed
      entries[]
        payment: id, date, amount, payee, method, memo
        note: id, date, memo
      tasks[]
        id, name, done
```

Amounts are stored as integers in minor currency units. The app calculates totals and balances from the ledger entries. PostgreSQL limits the serialized document to 4 MiB.

## Sign-in and access

1. The user enters their email and password. Supabase Auth verifies the credentials and issues a session. The browser SDK sends the user's access token with database requests.
2. The app calls `public.ledger_has_access()` to check whether the authenticated user appears in the allowlist. A project administrator can add another confirmed user by following the [account setup steps](../SUPABASE.md#approve-the-account).
3. Row-level security enforces the same approval check at the database. Each document read, insert, or update also requires `owner_id = auth.uid()`, where `auth.uid()` comes from the authenticated session. This applies equally to the UI and to direct API requests. Anonymous requests have no ledger-table privileges. Authenticated users cannot update ownership or grant themselves access.

Revoking allowlist membership blocks future ledger reads and writes while retaining the data. Deleting the Auth user cascades to their approval and stored ledger. Account creation and approval are currently admin-managed.

## Reads, writes, and concurrency

- Once the app has checked access, opening the ledger takes one data request for the document and revision. Returning focus to the app checks for updates. Calculating balances and navigating between sections use the loaded document.
- A save sends the whole document with a filter on the previously read revision. If another device saved first, the update affects zero rows and the app asks the user to reopen the editor with the latest data. The owner primary key prevents duplicate first saves.
- The primary keys support lookups for membership and the owner document. If larger ledgers, shared projects, or SQL reporting become important, move those entities into relational tables with indexed ownership and row-level security.

The [migration](../supabase/migrations/20261228080724_create_ledger_documents.sql) defines the schema and policies. See the [rollout notes](../SUPABASE.md) for the development and production setup.

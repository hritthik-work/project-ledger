# Branching and releases

| Branch | Purpose |
| --- | --- |
| `main` | Production history. The public Sites URL receives releases built from reviewed commits here. |
| `dev` | Integration branch for upcoming changes. Use local or private environments and test data. |
| `feature/<name>` | Start from `dev`. Open a pull request back into `dev`. |
| `hotfix/<name>` | Start from `main` for an urgent release. After the fix reaches `main`, merge it back into `dev`. |

Promote a release with a pull request from `dev` to `main`. Review the changes and require the Ledger build to pass before merging. GitHub Actions tests both branches. A passing build on `main` packages the production release. Publishing is an explicit Sites operation.

## Database changes

- Commit forward-only SQL migrations under `supabase/migrations`. Apply and verify them on a development database first. Keep a separate Supabase project or isolated branch for development once production uses Supabase.
- For production, apply backward-compatible migrations before publishing the matching `main` build. Configure the production Supabase URL and publishable key independently of development.
- Verify sign-in, a saved edit from another browser, and denied access for an unapproved user. For a regression, roll back to the last compatible Sites release. Repair an applied database migration with a new migration.

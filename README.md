# Project Ledger

Track commitments, payments, and work across projects. See [Branching and releases](BRANCHING.md) for the development and production workflow, and [Supabase integration](SUPABASE.md) for account setup, development configuration, and the browser-data import.

See [Database architecture](docs/DATABASE_ARCHITECTURE.md) for the current schema, ownership rules, and how email/password sign-in works.

## Check and build

Use Node 22 or later. Run `npm ci` and `npm test`. The build bundles the frontend with esbuild into the Sites Worker at `dist/server/index.js`.

## Releases

GitHub Actions tests both branches and packages releases from `main`. Sites publishes the reviewed production build from `main`. A workflow artifact by itself does not change the public site.

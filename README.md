# Project Ledger

Track commitments, payments, and work across projects. The hosted app has one sign-in and stores ledger entries in the browser. The ledger from the private Cloud preview stays under its original URL and storage origin.

## Check and build

Run `npm test` with Node 22 or later. There are no package dependencies. The build embeds the frontend assets in the Worker at `dist/server/index.js`.

## Releases

GitHub Actions tests pushes to `main`, pull requests, and manual runs. It produces a Sites archive paired with the workflow's source commit. Production is published explicitly in Sites using its configured source branch and the matching build. The GitHub workflow does not deploy automatically.

Set `LEDGER_USER`, `LEDGER_PASSWORD` (at least 16 characters), and `LEDGER_SESSION_KEY` (an independent random secret of at least 32 characters) as runtime secrets in Sites. Redeploy after changing secrets. Rotate the session key along with the password to invalidate existing sessions.

# Temporary administrator demonstration mode

The capstone preview lives at `/dashboard/admin/demo-preview`. It is available only to an approved administrator through the existing admin dashboard shell. The page starts in genuine production mode. Its Enable button loads generated data through the protected, read-only `/api/admin/demo-preview` GET route. The Disable button removes the preview immediately. The toggle is local to that page instance; it does not change a database row, cookie, shared setting, or another user's view. Leaving or reloading the page returns to genuine mode.

The preview reuses the deterministic generator in `scripts/demo-officials-core.cjs` with canonical fixture IDs held in memory. It produces 3,408 fictional profiles across 15 LGUs and 426 barangays, modeling 4,260 positions and 80% simulated coverage. It sends only names, positions, locations, fictional dates, and opaque preview IDs to the browser. No `User`, `SKOfficial`, session, credential, ID, attendance, report, or asset row is written. The page reads the genuine `SKOfficial` count separately and labels it as genuine; the simulated coverage calculation never includes it.

The standard admin dashboard, official directory, compliance reports, and ID Production continue to use the production database. Synthetic preview IDs cannot resolve to production official records or receive credentials through the preview. There are no edit, print ID, verify, or export actions on the preview page.

## Deployment after approval

Push the reviewed commit on `sktech-fresh-railway` and deploy the existing `SKTECH1.0` service only after explicit approval. No database migration, Railway variable, database seed, storage copy, DNS change, or custom-domain change is needed. Before release, confirm an approved admin sees Demo Preview, a non-admin receives forbidden access from `/api/admin/demo-preview`, and the ordinary dashboard and reports show unchanged genuine totals. Then enable the preview and check the generated dashboard, filters, pagination, and immediate disable behavior.

The earlier isolated-database scripts remain guarded for a separate Railway environment and are not part of this temporary production preview. Do not run any `seed:officials:demo:*` or `seed:geography:demo:*` command on `sktech-fresh`.

## Removal after the defense

Delete `src/app/dashboard/admin/demo-preview/`, `src/app/api/admin/demo-preview/`, and `src/lib/demo-official-preview.ts`; remove the two Demo Preview navigation entries from `src/app/dashboard/admin/layout.tsx`. Delete this document and `tests/demo-preview.test.cjs`. If the isolated-database seed workflow is no longer wanted, also remove its scripts, commands, tests, and `docs/demo-officials.md` in a separate reviewed change. Run lint, TypeScript, tests, and build, then deploy the removal with approval. No database cleanup is needed because this mode never inserts synthetic rows.

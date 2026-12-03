# Synthetic SK official demo dataset

> Superseded for the capstone defense by [temporary-demo-mode.md](temporary-demo-mode.md). The guarded database seed workflow below is not used on `sktech-fresh`.

This plan is for a separate `sktech-capstone-demo` Railway environment and database. It must not run against `sktech-fresh` or production. The UI banner appears only when `SKTECH_DEMO_DATASET=true`, the Railway environment name is `sktech-capstone-demo`, and its ID matches the configured demo ID.

## Calculation and architecture

The canonical repository dataset has 15 LGUs and 426 barangays. The supported `OfficialPosition` values are chairperson, councilor, secretary, and treasurer. The seed models one chairperson, seven councilors, one secretary, and one treasurer per barangay: 4,260 possible positions. Eight elected positions alone would be 3,408. Including the two appointed positions makes the 80% target **3,408 registered official records**. The connected dry run subtracts existing genuine canonical, positioned records from this target. The approximate ten genuine accounts mentioned in the request are not treated as a verified database count.

The main registry is `SKOfficial`, with optional `User`, `Municipality`, and `Barangay` relationships. `SKOfficialProfile` and `OfficialAdmission` are separate workflow records. The synthetic seed creates only `SKOfficial` rows, with valid stored municipality and barangay IDs, no `User`, no password, no profile photo, no identity document, no biometric data, and no QR credential. Synthetic email addresses use the reserved `example.com` domain and the `sktech-demo-2026-` marker. These rows cannot authenticate because they have no `User` record. Existing dashboard totals count all `SKOfficial` rows; the banner and environment isolation make those totals explicitly demonstration data. No production statistics are changed.

## Configuration

1. In Railway project `sktech-production`, choose **New Environment → Empty Environment** and name it `sktech-capstone-demo`. Do not duplicate `sktech-fresh`: duplication stages its services, variables, and configuration, which may include production references. Do not attach the existing custom domain.
2. In that environment, add a new PostgreSQL service named `sktech-capstone-postgres`. Confirm it is a new empty database volume in the demo environment. Keep it private; do not enable TCP public access.
3. Add a new application service sourced from `SKTech2026/SKTECH1.0`, branch `sktech-fresh-railway`. Set its root directory to the repository root. Leave automatic deployment disabled until the reviewed commit is explicitly approved for pushing and deployment. A local commit alone is not available to Railway.
4. Set the app's `DATABASE_URL` and `DEMO_DATABASE_URL` as references to the **demo Postgres service's private** `DATABASE_URL`. Set `DEMO_DATABASE_HOST` to the hostname of that private URL, without displaying or logging the URL. The expected form is `sktech-capstone-postgres.railway.internal`; use the actual host Railway shows.
5. From the demo environment's Railway settings, copy the environment ID into app variable `SKTECH_DEMO_ENVIRONMENT_ID`. Railway provides `RAILWAY_ENVIRONMENT_ID` and `RAILWAY_ENVIRONMENT_NAME` automatically. The script requires both the exact name and matching ID. `SKTECH_DEMO_DATASET=true` enables the banner. Do not reuse production auth secrets, mail credentials, Google OAuth credentials, AWS credentials, private S3 bucket credentials, or production URLs.
6. After a separately approved demo deployment, run schema migration **inside the demo app container only**, first checking the guarded target: `node -e "require('./scripts/demo-officials-core.cjs').validateTarget(process.env)"` then `npx prisma migrate deploy`. Use Railway SSH with explicit `--environment sktech-capstone-demo --service <demo-app-service>` targeting; never run migrations from an ambiguously linked environment. The migration step changes only the demo database.
7. Run `npm run seed:geography:demo` for the read-only geography plan. After checking it, run `npm run seed:geography:demo:apply` in the demo app container, then rerun the geography plan. This is canonical reference data only, not synthetic officials.
8. Run `npm run seed:officials:demo`, `npm run seed:officials:demo:verify`, and `npm run seed:officials:demo:cleanup` inside the demo app container. Review the reports before any synthetic insertion.

App variables and Railway-provided identity variables:

```text
DATABASE_URL=<reference to demo Postgres private DATABASE_URL>
RAILWAY_ENVIRONMENT_NAME=sktech-capstone-demo  (provided by Railway)
RAILWAY_ENVIRONMENT_ID=<demo environment ID> (provided by Railway)
SKTECH_DEMO_DATASET=true
SKTECH_DEMO_ENVIRONMENT_ID=<Railway ID of the dedicated demo environment>
DEMO_DATABASE_URL=<reference to demo Postgres private DATABASE_URL>
DEMO_DATABASE_HOST=<private hostname from that URL>
NEXTAUTH_SECRET=<new, demo-only random secret>
NEXTAUTH_URL=<new demo Railway URL, only after a demo deployment is approved>
NEXT_PUBLIC_BASE_URL=<same demo URL, if used>
NODE_ENV=production
```

Optional only if a feature is intentionally enabled with separate demo resources: `RAILWAY_BUCKET_ENDPOINT`, `RAILWAY_BUCKET_S3_NAME`, `RAILWAY_BUCKET_ACCESS_KEY_ID`, `RAILWAY_BUCKET_SECRET_ACCESS_KEY`, `RAILWAY_BUCKET_REGION`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `EMAIL_SERVER_HOST`, `EMAIL_SERVER_PORT`, `EMAIL_SERVER_USER`, `EMAIL_SERVER_PASSWORD`, `EMAIL_FROM`, `RESEND_API_KEY`, `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, `AI_SERVICE_URL`, `FACE_SECRET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, and `WEB_PUSH_SUBJECT`. Leave external delivery, OAuth, face services, push, and private bucket integration unconfigured for this dataset demonstration. Do not copy actual users, sessions, documents, biometric data, or S3 objects. `PRODUCTION_DATABASE_URL` is an optional comparison guard; it must never be used as a connection target.

The script accepts only a private `*.railway.internal` host whose parsed hostname exactly matches `DEMO_DATABASE_HOST`. Railway's private network is isolated by environment. Keep credentials in variables and never print them. The connected dry run checks that all 426 canonical barangays resolve uniquely to stored demo database IDs. Legacy rows do not increase the denominator.

## Customized ID template

Leave the production ID template and its bucket untouched. The new database will initially use the repository's built-in default template. If the customized design is required, export only the active template's canvas dimensions and non-personal field layout (`side`, `type`, `sourceKey`, `staticValue`, coordinates, `zIndex`, `fit`, `radius`, `styleJson`, and `visible`) from a **read-only** production query. Review every `staticValue` and `styleJson` value for personal content. Do not export `createdById`, `updatedById`, database IDs, `objectPath`, `publicUrl`, or any official record. If the design relies on background or logo assets, copy only verified generic design images into a new demo-only bucket and remap the field asset references to newly created demo assets. Do not copy photos, signatures, ID renders, QR images, or the production bucket. Import the reviewed design as a new template in the demo database only, then preview it before activation. This optional transfer is not automated or performed in Phase 2.

## Commands

```sh
npm run seed:officials:demo          # connected read-only plan
npm run seed:officials:demo:verify   # connected read-only verification
npm run seed:officials:demo:cleanup  # connected read-only cleanup preview
```

After reviewing the connected report and receiving explicit approval:

```sh
npm run seed:officials:demo:apply
npm run seed:officials:demo:verify
npm run seed:officials:demo:cleanup
npm run seed:officials:demo:cleanup:apply
```

The write commands require both `--apply` and `--confirm-demo-write`. The seed uses deterministic identifiers and a transaction. Cleanup selects only marked synthetic rows and refuses deletion if they gained login accounts, attendance, or profile change requests. It never deletes municipalities, barangays, genuine profiles, events, ID templates, or stored assets.

## Performance observations from code review

`/api/officials` paginates the ordinary list to 20 records by default, capped at 100. Its `grouped=true` path fetches every official and repeatedly filters the full array for each municipality and barangay; avoid this mode during thousands-record performance demonstrations. The admin ID Production page fetches only the latest 120 officials, so it will not display the whole demo dataset. `getComplianceMetrics()` loads all official rows into application memory and processes them; it should be profiled against the isolated database. Name search uses case-insensitive `contains` filters, which are unlikely to use the existing single-column indexes efficiently. No live query timings or mobile measurements are available without a demo environment.

## Current limit

The local workspace has no Railway CLI, connected Railway account, or demo environment variables. Therefore no Railway environment, demo database, schema, or canonical geography has been created from this workspace. Genuine counts, actual stored IDs, conflicts, expected live dashboard totals, and database resource usage remain unverified. The local test report uses canonical fixture IDs only and is not a connected database dry run. The local commit is intentionally unpushed, so Railway cannot yet deploy these scripts.

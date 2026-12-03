# Synthetic SK official demo dataset

This plan is for a separate `sktech-demo` Railway environment and database. It must not run against `sktech-fresh` or production. The UI banner appears only when `SKTECH_DEMO_DATASET=true` and `RAILWAY_ENVIRONMENT_NAME=sktech-demo`.

## Calculation and architecture

The canonical repository dataset has 15 LGUs and 426 barangays. The supported `OfficialPosition` values are chairperson, councilor, secretary, and treasurer. The seed models one chairperson, seven councilors, one secretary, and one treasurer per barangay: 4,260 possible positions. Eight elected positions alone would be 3,408. Including the two appointed positions makes the 80% target **3,408 registered official records**. The connected dry run subtracts existing genuine canonical, positioned records from this target. The approximate ten genuine accounts mentioned in the request are not treated as a verified database count.

The main registry is `SKOfficial`, with optional `User`, `Municipality`, and `Barangay` relationships. `SKOfficialProfile` and `OfficialAdmission` are separate workflow records. The synthetic seed creates only `SKOfficial` rows, with valid stored municipality and barangay IDs, no `User`, no password, no profile photo, no identity document, no biometric data, and no QR credential. Synthetic email addresses use the reserved `example.com` domain and the `sktech-demo-2026-` marker. These rows cannot authenticate because they have no `User` record. Existing dashboard totals count all `SKOfficial` rows; the banner and environment isolation make those totals explicitly demonstration data. No production statistics are changed.

## Configuration

Create a separate Railway environment and PostgreSQL database named for demo use. Import the canonical geography there using the existing guarded geography workflow, then configure:

```text
RAILWAY_ENVIRONMENT_NAME=sktech-demo
SKTECH_DEMO_DATASET=true
SKTECH_DEMO_ENVIRONMENT_ID=<Railway ID of the dedicated demo environment>
DEMO_DATABASE_URL=<dedicated demo PostgreSQL URL>
DEMO_DATABASE_HOST=<hostname from that URL>
```

Railway supplies `RAILWAY_ENVIRONMENT_ID`; the script requires it to match the configured demo ID. It rejects a URL identical to `PRODUCTION_DATABASE_URL` when provided, a host mismatch, a non Railway host, and other environment names. Keep credentials in environment variables; never put them in a command line or report. The connected dry run checks that all 426 canonical barangays resolve uniquely to existing database IDs. Legacy rows do not increase the denominator.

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

The local workspace has no `DEMO_DATABASE_URL`, `DEMO_DATABASE_HOST`, `RAILWAY_ENVIRONMENT_NAME`, or `SKTECH_DEMO_DATASET` configured. Therefore genuine counts, actual stored IDs, conflicts, expected live dashboard totals, and database resource usage remain unverified. The local test report uses canonical fixture IDs only and is not a connected database dry run.

# PostgreSQL-backed synthetic testing data

Defense simulation data reuses `scripts/demo-officials-core.cjs` and is stored only in the already-prepared `capstone_demo.synthetic_officials` table. The deterministic dataset contains 480 fictional profiles across 15 LGUs and 426 canonical barangays, with registrations dated from October 1, 2026 through the current date. The integration does not create schema objects or write to `SKOfficial`, `SKOfficialProfile`, `User`, attendance, identity, or reporting tables.

Administrator and assigned municipal staff workspaces keep their normal SKTECH pages and genuine metrics. Enabling testing data adds separately labeled summaries; it does not replace or increment genuine counts. Municipal synthetic queries are scoped in SQL to the staff member's assigned municipality before aggregation. Synthetic profiles are read-only and have no login, ID, QR, biometric, attendance, invitation, or report actions.

The Administrator Settings and assigned Staff Settings pages contain the mode control. Genuine data is the default. The `sktech.simulation` cookie is signed, HTTP-only, secure in production, session/account bound, and expires after four hours. The testing directory is served through the authorized no-store `GET /api/admin/demo-preview` route only while the signed mode is active.

## Seed procedure

The default command is a local deterministic dry run and does not connect to PostgreSQL:

```powershell
npm run seed:synthetic-officials
```

Review the expected count and dataset distribution first. The guarded write form is:

```powershell
npm run seed:synthetic-officials -- --apply --confirm-capstone-demo-write
```

The applied operation uses the existing `DATABASE_URL`, refuses non-Railway hosts, verifies the isolated table contains no genuine rows, replaces only the previously seeded synthetic rows in one transaction, inserts parameterized batches, and verifies all 480 expected rows before commit. It aborts and rolls back if the table contains unexpected rows or a conflicting dataset. This implementation deliberately does not create the schema or table. Do not execute the applied form until the operator has confirmed `DATABASE_URL` points to the existing `sktech-fresh` PostgreSQL service.

## Cleanup after the defense

Preview the cleanup command first:

```powershell
npm run cleanup:synthetic-officials
```

The guarded cleanup command is:

```powershell
npm run cleanup:synthetic-officials -- --apply --confirm-synthetic-cleanup
```

It deletes only rows where `is_synthetic IS TRUE` from `capstone_demo.synthetic_officials`, inside a transaction. It preserves the schema and table. Do not restore the full manual backup for routine cleanup, because that could erase legitimate registrations created after the backup.

## Remove the integration after the defense

1. Remove `SyntheticDataSummary` imports and `getSyntheticSummary` calls from the admin and staff dashboard, analytics, and provincial analytics pages.
2. Remove the `showSyntheticData` prop and `SyntheticOfficialDirectory` section from `src/app/dashboard/officials/page.tsx`, plus the prop from admin and staff profiling route wrappers.
3. Remove the testing-data section and `SimulationSettingsToggle` from `src/components/dashboard/settings-panel.tsx`; remove `simulationAvailable` and `simulationEnabled` props from both settings routes.
4. Remove `/api/admin/demo-preview` and `/api/simulation-mode` routes, then remove `src/lib/demo-official-preview.ts`, `src/lib/synthetic-officials-db.ts`, `src/lib/synthetic-officials-analytics.ts`, `src/lib/simulation-security.ts`, `src/lib/simulation-session.ts`, `src/lib/simulation-client.ts`, `SimulationSettingsToggle.tsx`, `SyntheticDataSummary.tsx`, and `SyntheticOfficialDirectory.tsx`.
5. Remove the `randomUUID` import and `simulationSessionId` assignment from `src/lib/auth.ts`; remove `authSessionId` and `simulationSessionId` declarations from `src/types/next-auth.d.ts`.
6. Remove `clearSimulationCookie` imports and calls from `src/components/auth/LogoutConfirmButton.tsx` and `src/app/mobile/staff-scanner/scanner-client.tsx`.
7. Remove the `seed:synthetic-officials` and `cleanup:synthetic-officials` scripts and delete `scripts/synthetic-officials-db.cjs`, `tests/synthetic-fixture.cjs`, and the synthetic integration tests. Keep the existing isolated-database generator and its separate seed tooling if still needed.
8. Clear the `sktech.simulation` cookie through `POST /api/simulation-mode` with `{ "enabled": false }` before removing that route, or let its four-hour expiration elapse. No database cleanup is needed after the guarded cleanup command has run.
9. Run TypeScript, lint, remaining regression tests, and the production build. No migration, Railway configuration change, environment-variable change, or DNS change is required.
# Casebook REST API Reference (`/api/v1`)

Base URL: `http://localhost:4000/api/v1`  
Authentication: `Authorization: Bearer <accessToken>` (15m JWT) + `refreshToken` httpOnly cookie.

## Health
- `GET /health` — Service health check.

## Auth & Users
- `POST /auth/login` — `{ username, password }` → `{ accessToken, user }` or `{ mfaRequired: true, challenge }`.
- `POST /auth/mfa` — `{ challenge, code: "246810" }` → `{ accessToken, user }`.
- `POST /auth/refresh` — Rotates refresh cookie and returns new `{ accessToken }`.
- `POST /auth/logout` — Clears refresh cookie and logs `LOGOUT`.
- `GET /auth/me` — Current authenticated user profile.
- `GET /auth/roles` — Lists seeded role definitions.
- `GET /auth/users` *(Super Admin)* — Lists all user accounts.
- `POST /auth/users` *(Super Admin)* — Creates user (min 12 char password).
- `PUT /auth/users/:id` *(Super Admin)* — Updates role, jurisdiction, assignedCases, MFA, or active flag.

## Records & Case Dossiers
Module slugs: `fir-case-registration`, `complainant-informant`, `victim-management`, `accused-suspect-management`, `arrest-custody`, `property-muddemal-management`, `charge-sheet-final-report`, `court-disposal-appeal`, `criminal-history-dossier-history-sheet`, `witness-management`, `station-registers`.

- `GET /records/:module` — Paginated, scoped list. Query params: `search`, `phonetic`, `status`, `ps`, `district`, `year`, `section`, `from`, `to`, `logic` (`AND`/`OR`), `conditions` (JSON array), `page`, `limit`.
- `GET /records/:module/:id` — Fetch single record within jurisdiction.
- `POST /records/:module` — Create record with SRS + Master + Cross-field validation.
- `PUT /records/:module/:id` — Update record within jurisdiction.
- `POST /records/:module/:id/verify` — SHO / District SP / Super Admin verification.
- `DELETE /records/:module/:id` — Soft-delete with audit log.
- `GET /cases/:caseId/:childModule` — List child records linked to `Case_ID`.
- `GET /search/global?q=&phonetic=true` — Cross-module search with optional Soundex matching.

## Saved Searches
- `GET /saved-searches?module=`
- `POST /saved-searches` — `{ name, module, filters }`
- `DELETE /saved-searches/:id`

## Master Data
Types: `state`, `range`, `district`, `subdivision`, `police-station`, `act`, `section`, `crime-head`, `property-type`, `court`, `rank`, `religion`, `occupation`, `offender-class`.
- `GET /masters/:type?parentCode=`
- `POST /masters/:type` *(Super Admin)*
- `PUT /masters/:type/:id` *(Super Admin)*
- `DELETE /masters/:type/:id` *(Super Admin soft archive)*

## Excel Import & Export
- `POST /import/upload` — Multipart `.xlsx`/`.xls`/`.csv` upload → returns `{ batchId, sheets }`.
- `POST /import/validate` — `{ batchId, mapping, columnMapping }` → returns staged validation preview, errors, and duplicate FIRs.
- `GET /import/error-report/:batchId` — Downloads `.xlsx` validation error report.
- `POST /import/commit` — `{ batchId, approveDuplicates }` → commits valid rows & logs `IMPORT`.
- `GET /import/history` — Lists recent import batches.
- `GET /export/:module` — Downloads `.xlsx` (Data + Metadata + Watermark) or `.csv`. Supports `format`, `preset` (`court`/`ncrb`), `columns`, `status`, `ps`, `from`, `to`, `search`. Automatically masks PII below `DISTRICT_SP`.

## Dashboard, Reports & Audit
- `GET /dashboard/summary` — Aggregated counts, 12-month trend, crime heads, PS comparison, property recovery, pending >60 days.
- `GET /reports/:reportType` — Types: `monthly-crime`, `case-status`, `accused-wise`, `property`, `court-disposal`, `io-performance`, `criminal-history`. Pass `?format=xlsx` to download Excel.
- `GET /audit` *(Super Admin / Auditor)* — Filterable by `action`, `userId`, `from`, `to`.
- `GET /audit/export` *(Super Admin / Auditor)* — Downloads `.xlsx` audit export.
- `POST /audit/verify` *(Super Admin)* — Recomputes SHA-256 hash chain from `GENESIS`.

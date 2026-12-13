# Casebook — Standalone Criminal Data Maintenance Portal

Local full-stack TypeScript prototype implementing **SRS/CDMP/2026-FINAL (v3.0)** using **React (Vite)**, **Node.js / Express**, and **MongoDB**.  
All records, jurisdictions, and credentials in this repository are **synthetic training data**. The portal is completely standalone and does **not** connect to CCTNS, ICJS, NCRB, or any external police system.

## Implemented Capabilities

- **All 11 SRS Record Modules (Exhaustive Field Catalog):**
  1. FIR / Case Registration (46 fields)
  2. Complainant / Informant (34 fields)
  3. Victim Management (24 fields, including POCSO age & compensation checks)
  4. Accused / Suspect Management (57 fields, previous convictions & risk flags)
  5. Arrest & Custody (30 fields)
  6. Property / Muddemal Management (31 fields)
  7. Charge Sheet / Final Report (25 fields)
  8. Court Disposal & Appeal (28 fields, auto-computed `Case_Duration_Days`)
  9. Criminal History / Dossier / History Sheet (24 fields)
  10. Witness Management (18 fields)
  11. Station Registers (GD, Crime History, Stolen Property, Muddemal, Arrests, Absconders, Missing Persons, Unclaimed Property, Firearms, Surveillance)
- **Case Dossier & Guided Case Wizard:**
  - Multi-step **New Case Wizard** (`/cases/new`) capturing FIR, Complainant, Victim, Accused, and Property together.
  - Tabbed **Case Detail** (`/cases/:id`) linking all child records to the parent FIR.
- **Role-Based Access Control (9 Roles) & Jurisdiction Enforcement:**
  - `SUPER_ADMIN`, `STATE_OFFICER`, `RANGE_DIG`, `DISTRICT_SP`, `SDPO`, `SHO`, `IO` (assigned cases only), `DATA_ENTRY` (create-only), `AUDITOR` (read-only + audit).
  - JWT access token (15 min) + httpOnly refresh token (7 days) + MFA challenge (`246810`) for privileged accounts.
- **Excel Import & Export:**
  - `.xlsx`, `.xls`, and `.csv` (UTF-8 BOM) upload with multi-sheet support, interactive sheet-to-module and column-to-field mapping, MongoDB staging, validation preview, downloadable Excel error report, and duplicate FIR manual review queue.
  - Watermarked `.xlsx` (Data + Metadata sheets) and `.csv` export with column selection, presets (Court / NCRB), date/status/PS filters, and automatic PII masking for roles below `DISTRICT_SP`.
- **Search, Query Builder, Dashboard & Reports:**
  - Global cross-module search (`⌘ K` / `Ctrl K`) with Soundex phonetic name matching, Advanced Query Builder (`AND`/`OR`, 9 operators), and saved searches.
  - Dashboard analytics + 7 Standard Reports with in-app preview and `.xlsx` download.
- **Immutable Hash-Chained Audit Trail:**
  - Append-only SHA-256 hash-chained `AuditLog` covering authentication, access-denied (`403`), CRUD, verify, master changes, imports, and exports, with chain verification and Excel export.

---

## Quick Start

### 1. Start MongoDB
Using Docker Compose:
```bash
docker compose up -d
```

### 2. Configure Environment
```bash
cp .env.example .env
```
Default values in `.env.example`:
- `PORT=4000`
- `MONGODB_URI=mongodb://127.0.0.1:27017/crime_portal_demo`
- `JWT_SECRET=replace-with-a-long-random-local-secret`
- `CLIENT_ORIGIN=http://localhost:5173`
- `UPLOAD_MAX_MB=10`

### 3. Install Dependencies & Seed Database
Requires **Node.js 20+** (tested with Node 22).
```bash
npm install
npm run seed
```

### 4. Generate Synthetic Import Workbooks (Optional)
```bash
npm --workspace server run samples
```
Creates demo `.xlsx` and `.csv` files in `samples/` for testing the Import Wizard.

### 5. Run Development Servers
```bash
npm run dev
```
- Frontend: http://localhost:5173
- Backend API: http://localhost:4000/api/v1/health

### 6. Build for Production
```bash
npm run build
npm start
```

---

## Deploy to Render

The repository includes [render.yaml](render.yaml) and `.node-version` (`22`) for single-origin Web Service deployment (the Express server serves both `/api/v1/*` and the built React `client/dist` SPA, ensuring refresh cookies and routing work out of the box).

### Option A: Render Blueprint (`render.yaml`)
1. Push the repository to GitHub/GitLab.
2. In Render Dashboard, select **New → Blueprint** and connect the repository.
3. Provide **`MONGODB_URI`** (your MongoDB Atlas connection string, e.g. `mongodb+srv://...`) when prompted. `JWT_SECRET` is auto-generated.
4. Once deployed, seed demo data once from Render Shell (or locally pointing `.env` to Atlas):
   ```bash
   npm run seed
   ```

### Option B: Manual Render Web Service
- **Runtime:** Node (20+)
- **Build Command:** `npm install --include=dev && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/v1/health`
- **Environment Variables:**
  - `NODE_ENV=production`
  - `MONGODB_URI=<your-mongodb-atlas-uri>`
  - `JWT_SECRET=<random-32+-char-secret>`
  - `UPLOAD_MAX_MB=10`

---

## Demo Credentials

All seeded demo accounts share the password **`DemoAccess2026!`**  
Privileged MFA code (for `demo.admin` and `demo.state`): **`246810`**

| Username | Role | Scope / Jurisdiction | Capabilities |
|---|---|---|---|
| `demo.admin` | `SUPER_ADMIN` | Statewide (`DEMO-01`) | Full access, Master Data, Users, Audit Verify (MFA) |
| `demo.state` | `STATE_OFFICER` | Statewide (`DEMO-01`) | Read, Reports, Unmasked Export (MFA) |
| `demo.range` | `RANGE_DIG` | Central Range (`RANGE-01`) | Read & Export within Range |
| `demo.sp` | `DISTRICT_SP` | North District (`DIST-01`) | Read, Create, Update, Verify, Unmasked Export |
| `demo.sdpo` | `SDPO` | North Division (`SUB-01`) | Read & Update within Sub-Division |
| `demo.sho` | `SHO` | Riverbend PS (`PS-001`) | Create, Update, Delete, Verify, Masked Export |
| `demo.io` | `IO` | Assigned Cases (`DEMO-CASE-001`, `DEMO-CASE-004`) | View/Update assigned cases & linked child records |
| `demo.entry` | `DATA_ENTRY` | Riverbend PS (`PS-001`) | Create-only (cannot update, verify, or delete) |
| `demo.audit` | `AUDITOR` | Statewide (`DEMO-01`) | Read-only records & Audit Trail view/export |

---

## Project Structure

```
├── client/                 # React 18 + Vite + TypeScript frontend
│   └── src/
│       ├── components/     # FieldInput (master/array editors), GlobalSearchModal
│       ├── lib/            # Axios API client & SRS field catalog
│       └── pages/          # Dashboard, RecordsPage, CaseDetailPage, NewCaseWizard,
│                           # ReportsPage, ImportPage, ExportPage, MasterPage,
│                           # UsersPage, AuditPage
├── server/                 # Node.js + Express + Mongoose + TypeScript API
│   └── src/
│       ├── catalog/        # Exhaustive SRS field definitions
│       ├── middleware/     # JWT auth, RBAC, scope builder, error handler
│       ├── models/         # Mongoose schemas & indexes
│       ├── routes/         # auth, records, importExport, insights
│       ├── services/       # validation (sync + async), SHA-256 audit chain
│       └── seed/           # Synthetic dataset & sample workbook generator
├── docs/                   # API reference & Postman collection
├── samples/                # Synthetic Excel & CSV test workbooks
└── docker-compose.yml      # Local MongoDB 7 service
```

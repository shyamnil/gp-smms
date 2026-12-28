# GP-SMMS — Gram Panchayat Scheme Management System

A full-stack scheme planning, implementation, geotagged progress, inspection, fund and reporting platform for **Gram Panchayats of West Bengal**.

> **Development / test build — dummy data only.**
> Every record in this repository and its seed database is sample test data created for demonstration and acceptance testing. None of it is an official record of the Government of West Bengal. The public portal, PDFs and apps carry a visible "test data / not an official government record" notice.

## What is included

| Part | Location | Technology |
|---|---|---|
| Backend REST API + PDF/Excel/ZIP | `backend/` | PHP 8.2+ / Laravel 12, MySQL 8, Sanctum tokens, dompdf, PhpSpreadsheet, ZipArchive |
| Web application (admin + public portal) | `frontend/` | React 18, TypeScript, Vite 6, Tailwind CSS 3, Recharts |
| GeoTrack Android app | `mobile/geotrack/` | Flutter 3 / Dart 3 |
| Inspection Android app | `mobile/inspection/` | Flutter 3 / Dart 3 |
| Documentation | `docs/` | SRS, architecture, database, API, user guide, deployment |
| Local runtime helpers | `scripts/` | PHP/MySQL launchers and API smoke script |

Public home page shows the **Chief Minister, Shri Suvendu Adhikari**, the **Minister for Panchayats and Rural Development, Shri Dilip Ghosh**, and the **Minister of State, Shri Santanu Pramanik**, with photographs and source credits held in `backend/public/images/leaders/` and the public API. Names are as verified on 24 December 2026. Verify again before any real deployment.

## Main capabilities

- **Hierarchy and jurisdiction:** Super Admin, State Admin, District Admin, Sub-Division Admin, Block Admin, GP Admin, Inspection User. Every list, write and approval is filtered by the officer's jurisdiction.
- **GP profile:** contact details, Sansads, Sansad members, staff.
- **Planning and approvals:** budgets, annual activities, bulk approval with approval document, abandoned activities, supplementary plans (GP → Sub-Division → Block → District, with Block bypass when required), technical and administrative approvals.
- **Implementation:** work orders with PDF and bulk ZIP, geo-tagged three-stage progress (before / ongoing / completed) with GPS and photo, verification, rejection, publication.
- **Inspections:** ready-for-inspection list, inspection request generation, assignment of eligible officers (Block/Sub-Division), GPS-constrained start within 1 km of the worksite, inspection report with photos, review (approve / reject / return).
- **Finance:** fund master, receipts, allocations, final bills, payments, ledger history.
- **Public portal:** district / block / GP / financial-year selectors, 11 tabs, 11 downloadable PDF reports, public activity verification page.
- **Documents and reports:** uploads and downloads, Excel exports, ZIP bundles, annual plan and Form 36 PDFs, public reports.
- **Governance:** notifications, audit logs, configurable inspection thresholds and settings, user management with bulk validation and bulk import, password reset.
- **Government-style web UI:** emblem, app name, office and user details, notifications, profile, logout, collapsible role-based sidebar, department footer with copyright, version and helpdesk.

## Repository structure

```
backend/                 Laravel 12 API
  app/Http/Controllers/  Api controllers (Public, Auth, Planning, Implementation, Inspection, Finance, ...)
  app/Services/          Workflow, status engine, PDF, reports, audit, notifications
  database/migrations/   Schema (50 GP-SMMS tables + framework tables)
  database/seeders/      Sample jurisdictions, users, plans, funds, inspections
  routes/api.php         ~125 API routes
  resources/views/pdf/   PDF templates (work order, Form 36, annual plan, supplementary, reports)
  public/                Entry point, images, demo photos, uploaded documents
frontend/                React + TypeScript web app (admin and public portal)
mobile/geotrack/         GeoTrack Android app (GP staff: geo-tagged progress)
mobile/inspection/       Inspection Android app (assigned inspection officers)
docs/                    SRS, architecture, database, API, user guide, deployment
scripts/                 php.sh, mysql.sh, api-smoke.mjs
```

## Quick start (Linux / macOS, local runtime)

Prerequisites: PHP 8.2+ (extensions: mbstring, openssl, pdo_mysql, zip, gd, fileinfo, xml, curl), MySQL 8+, Composer, Node.js 20+.

1. **Database** (example):
   ```sql
   CREATE DATABASE gp_smms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'gp_smms'@'localhost' IDENTIFIED BY 'change-this-strong-password';
   GRANT ALL PRIVILEGES ON gp_smms.* TO 'gp_smms'@'localhost';
   FLUSH PRIVILEGES;
   ```
2. **Backend**
   ```bash
   cd backend
   cp .env.example .env        # edit DB_* and FRONTEND_URL
   composer install
   php artisan key:generate
   php artisan migrate --seed --force
   php artisan storage:link
   php artisan serve --host=0.0.0.0 --port=8000
   ```
   Seeding creates demo jurisdictions, 19 sample users and dummy programme data. Seeding is required for the public portal to show data.
3. **Web app**
   ```bash
   cd frontend
   npm ci
   npm run dev                 # http://localhost:3000
   ```
   For production: `npm run build`, then serve `frontend/dist` and reverse-proxy `/api`, `/uploads`, `/demo`, `/images` to the Laravel backend. See `docs/DEPLOYMENT.md`.
4. **Mobile apps**: follow `mobile/geotrack/README.md` and `mobile/inspection/README.md` (`flutter run --dart-define=API_BASE_URL=http://<host>:8000/api`). For a real Android phone, follow the step-by-step guide `docs/MOBILE_TESTING.md` (LAN IP, `adb reverse`, login accounts, sample worksites, offline test).

## Sample accounts (development / test data)

Password for every sample account: **`Wb@123456`**

| Role | Login (email) | Name / designation | Jurisdiction |
|---|---|---|---|
| Super Admin | `superadmin@wb.gov.in` | System Administrator | State-wide |
| State Admin | `state@wb.gov.in` | State Nodal Officer | State-wide |
| District Admin | `district.pur@wb.gov.in` | District Magistrate, Purba Medinipur | Purba Medinipur |
| District Admin | `district.hug@wb.gov.in` | District Magistrate, Hooghly | Hooghly |
| Sub-Division Admin | `sd.tamluk@wb.gov.in` | Sub-Divisional Officer, Tamluk | Tamluk |
| Sub-Division Admin | `sd.arambagh@wb.gov.in` | Sub-Divisional Officer, Arambagh | Arambagh |
| Block Admin | `block.tamluk@wb.gov.in` | Block Development Officer, Tamluk | Tamluk Block |
| Block Admin | `block.matangini@wb.gov.in` | Block Development Officer, Matangini | Matangini Block |
| Block Admin | `block.arambagh@wb.gov.in` | Block Development Officer, Arambagh | Arambagh Block |
| GP Admin | `gp.srirampur@wb.gov.in` | Pradhan, Srirampur GP | Srirampur GP |
| GP Admin | `gp.nandakumar@wb.gov.in` | Pradhan, Nandakumar GP | Nandakumar GP |
| GP Admin | `gp.basudevpur@wb.gov.in` | Pradhan, Basudevpur GP | Basudevpur GP |
| GP Admin | `gp.kola@wb.gov.in` | Pradhan, Kola GP | Kola GP |
| GP Admin | `gp.gourhati@wb.gov.in` | Pradhan, Gourhati GP | Gourhati GP |
| GP Admin | `gp.tirol@wb.gov.in` | Pradhan, Tirol GP | Tirol GP |
| Inspection User | `inspector.sd.tamluk@wb.gov.in` | Sri Saikat Bhowmik | Tamluk Sub-Division |
| Inspection User | `inspector.block.tamluk@wb.gov.in` | Sri Bappa Bag | Tamluk Block |
| Inspection User | `inspector.sd.arambagh@wb.gov.in` | Smt. Rupa Ghosh | Arambagh Sub-Division |
| Inspection User | `inspector.block.arambagh@wb.gov.in` | Sri Tapan Dolui | Arambagh Block |

The login page has quick-fill buttons for these accounts. The exact names/designations are also visible in `backend/database/seeders`.

## Workflow (summary)

```
Draft activity -> Submitted -> Plan Approved (bulk approval + approval document)
  -> Technical Approved -> Administrative Approved (Work Order generated)
  -> Work Ongoing -> Work Completed (three geo-tagged stages captured)
  -> Inspection Pending (request generated) -> Inspection Completed (report approved)
  -> Final Bill Submitted -> Payment Processed
```

Abandoned activities are recorded separately and can be replaced through a supplementary plan:
GP submits supplementary plan → Sub-Division → Block → District (Block may be bypassed) → approved items are merged into the plan.

## Verification status

- Backend API smoke test (`scripts/api-smoke.mjs`): **66 passed, 0 failed** on a freshly seeded database.
- Frontend production build (`npm run build`): passes (one bundle-size warning only).
- Web UI: checked in headless Chromium (Playwright) at 1440×950 on a freshly seeded database. The check covered the home page, all 11 Citizen Portal tabs (with Srirampur GP selected), the verification page, the login page (including a rejected bad password), and every admin page for all 7 roles. It also created and deleted a draft activity, opened the supplementary, inspection, user, activity and report dialogs, and generated a PDF from the Reports page. Result: no unexpected console errors, page errors or API failures. Screenshots are in `.runtime/screens/` (home, portal and portal tabs, login, verify, GP Admin, Super Admin, Block Admin and Inspection User pages).
- Flutter apps: source is in `mobile/`. Both apps compile into release APKs (debug signing key) but were not run on a device yet. Build steps are in the mobile READMEs and `docs/DEPLOYMENT.md`. The APKs are about 52 MB each, so they are not stored in this repository; they are shared as separate files on the repository's Releases page.
- PDFs/Excel/ZIP: all 11 public PDF types and the Reports page download return a valid PDF file (checked by the API smoke test and the browser check). The PDF page layout and the Excel/ZIP contents were not opened in a viewer here.

## Documentation

- [docs/SRS.md](docs/SRS.md) — software requirements specification
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture, roles, workflows, directory structure, security
- [docs/DATABASE.md](docs/DATABASE.md) — ER diagram and table reference
- [docs/API.md](docs/API.md) — REST API reference and examples
- [docs/USER_GUIDE.md](docs/USER_GUIDE.md) — role-wise operating guide
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Linux production deployment, Windows setup, APK builds, backup
- [docs/MOBILE_TESTING.md](docs/MOBILE_TESTING.md) — test GeoTrack and Inspection on a real Android device: API base URL, login details, sample works, offline test

## Helpdesk (sample)

GP-SMMS Helpdesk · Panchayats and Rural Development Department · `helpdesk@gp-smms.local` · 1800-000-000 (toll-free, test number). Replace with the official helpdesk details before production.

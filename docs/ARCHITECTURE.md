# Architecture — GP-SMMS

## 1. High-level design

GP-SMMS is a three-tier system:

```
+--------------------------+   +--------------------------+   +----------------------------+
|  React SPA (frontend/)   |   |  Flutter apps (mobile/)  |   |  Public browser          |
|  Admin console + portal  |   |  GeoTrack, Inspection    |   |  (home / portal / verify)|
+------------+-------------+   +------------+-------------+   +-------------+--------------+
             | /api (bearer)                | /api (bearer)               | /api/public/*
             +------------------------------+-----------------------------+
                                            v
                             +-------------------------------+
                             |  Laravel 12 REST API (backend)|
                             |  Routes -> Controllers ->     |
                             |  Services -> Query Builder    |
                             |  Sanctum auth, RBAC + scope   |
                             +---------------+---------------+
                                             |
              +------------------------------+------------------------------+
              v                              v                              v
     +----------------+            +-------------------+          +---------------------+
     | MySQL 8 (50    |            | Local filesystem  |          | PDF/Excel/ZIP       |
     | domain tables) |            | uploads, photos,  |          | dompdf, PhpSpread-  |
     |                |            | public assets     |          | sheet, ZipArchive   |
     +----------------+            +-------------------+          +---------------------+
```

- **Single origin in production:** the SPA and public pages are served as static files by the web server; `/api`, `/uploads`, `/demo` and `/images` are reverse-proxied to Laravel. In development Vite proxies those prefixes to `http://127.0.0.1:8000`.
- **Stateless API clients:** web and mobile clients authenticate with `Authorization: Bearer <token>` (Laravel Sanctum personal access tokens). Tokens are revoked on logout and disabled users are blocked by middleware.
- **No SPA framework on the backend:** the backend is API-only (plus Blade views used solely for PDF rendering).

## 2. Technology choices

| Layer | Choice | Reason |
|---|---|---|
| Backend | PHP 8.2+ / Laravel 12 | Required PHP/MySQL stack; built-in validation, ORM/query builder, migrations, queue/cache, Sanctum |
| Database | MySQL 8 | Required; InnoDB transactions for workflow integrity |
| PDF | barryvdh/laravel-dompdf (Blade templates) | Server-side PDFs with Government-style layouts |
| Excel | PhpSpreadsheet | Native `.xlsx` exports |
| ZIP | PHP ZipArchive | Bulk work orders and documents |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS 3, Recharts, lucide-react, react-router-dom | Fast SPA, typed API layer, responsive UI |
| Mobile | Flutter 3 / Dart 3 with `http`, `shared_preferences`, `image_picker`, `geolocator`, `intl` | One codebase for Android; camera + GPS + offline queue |

## 3. Backend design

### 3.1 Request pipeline
`routes/api.php` → `auth:sanctum` (for protected groups) → controller action → jurisdiction-scoped query → validation (`$request->validate`) → service/transaction → JSON response. Standard error shapes: `{ "message": "...", "errors": { "field": ["..."] } }` with 422 validation errors, 401 unauthenticated, 403 forbidden, 404 not found.

### 3.2 Controllers (namespace `App\Http\Controllers\Api`)
- `PublicController` — public home, portal data, public report downloads, public verification.
- `AuthController` — login, logout, current user, profile, password.
- `GpProfileController` — GP profile, Sansads, members, staff.
- `BudgetController`, `ActivityController`, `ApprovalController`, `SupplementaryController` — planning and approvals.
- `TechnicalController`, `AdministrativeController`, `WorkOrderController` — pre-implementation approvals and work orders.
- `ProgressController`, `GeoController` — web and mobile geo-tagged physical progress.
- `InspectionController` — web inspection management, assignment, review and mobile inspection endpoints.
- `FundController`, `FinanceController` — funds, receipts, allocations, final bills, payments, ledger.
- `ReportController` — report data and downloads (PDF/Excel), `DocumentController` — uploads/downloads.
- `UserController`, `SettingController`, `NotificationController`, `AuditLogController`, `DashboardController`.

### 3.3 Services
- **Workflow / status engine** — defines allowed activity statuses and transitions; rejects illegal jumps; records `status_transitions`.
- **Audit** — writes `audit_logs` entries (actor, action, module, entity, description, old/new values, IP, user agent).
- **Notifications** — creates in-app notifications for the target role/jurisdiction on workflow events.
- **Report/PDF/Excel helpers** — produce report data and downloadable files.

### 3.4 Jurisdiction model
Each user has one role and a jurisdiction record (state, district, subdivision, block, or GP; inspection users also carry a jurisdiction scope and district/subdivision/block). List queries start from the actor's scope: state-wide for State/Super Admin, district-wide for District Admin, and so on down to GP Admin (own `gp_id`) and Inspection User (only requests where they have an assignment; read-only in web). Write actions re-check entity ownership and role permissions.

### 3.5 File storage
- Uploaded documents/progress photos: `backend/storage/app/public/...` exposed via `/uploads/...` (dev: `storage:link` + proxy; prod: nginx alias to `public/uploads` or storage).
- Seeded demo photographs: `backend/public/demo/progress/`; leadership photos and emblem: `backend/public/images/`.
- Images are returned as `/<file_path>` for display. Authenticated downloads go through `/api/documents/{id}/download` with jurisdiction checks.

## 4. Frontend design

- `src/lib/api.ts` — fetch wrapper (`/api` base), token store (`gp_smms_token` in localStorage), JSON API helper `api`, blob download helpers `fetchFile`/`fetchPostFile`, 401 event that logs out the user.
- `src/lib/roles.ts` — role names, menu definitions and permission groups (`notInspector`, `canManageUsers`, `canSetThresholds`, `allRoles`).
- `src/context/AuthContext.tsx` — session state, login/logout, user profile refresh.
- `src/components/AdminLayout.tsx` — top government bar with emblem, app name, office and user details (name, designation, mobile, email), notifications bell, profile, logout; collapsible role-based sidebar; footer (department, copyright, version, helpdesk).
- `src/components/PublicLayout.tsx` — public header/footer with Government of West Bengal identity, navigation and test-data disclaimer.
- `src/components/ui.tsx` — shared buttons, inputs, cards, tables, modals, badges, toasts.
- Pages (`src/pages/`): `HomePage`, `PublicPortalPage`, `VerifyPage`, `LoginPage`, `DashboardPage`, `GpProfilePage`, `BudgetsPage`, `ActivitiesPage`, `ApprovedPlansPage`, `SupplementaryPage`, `TechnicalPage`, `AdministrativePage`, `ProgressPage`, `WorkOrdersPage`, `InspectionsPage`, `FundsPage`, `FinancePage`, `UsersPage`, `ReportsPage`, `SettingsPage`.

Routes:

| Path | Access | Purpose |
|---|---|---|
| `/` | Public | Home with leadership, stats, schemes, works, notices |
| `/portal` | Public | GP-wise public disclosure portal (11 tabs, report downloads) |
| `/verify/:id` | Public | Verify an activity record |
| `/login` | Public | Sign in with quick-fill sample accounts |
| `/admin` | Authenticated | Role-specific dashboard |
| `/admin/profile`, `/budgets`, `/activities`, `/approved-plans`, `/supplementary`, `/technical`, `/administrative`, `/progress`, `/work-orders`, `/funds`, `/finance`, `/reports` | Non-inspector roles | Module pages, filtered by role/jurisdiction |
| `/admin/inspections` | All roles | Inspection management (inspectors read-only) |
| `/admin/users` | Super/State Admin (per role gate) | User administration, bulk import, audit view |
| `/admin/settings` | Super/State Admin (per role gate) | System settings and inspection thresholds |

## 5. Mobile apps

Both apps are standalone Flutter projects calling `/api` with bearer tokens and `Accept: application/json`, built with `--dart-define=API_BASE_URL=...`.

**GeoTrack (GP staff)**
- Endpoints: `/auth/login`, `/geo/dashboard`, `/geo/activities`, `/geo/activities`, `/geo/activities/{id}/history`, `/geo/progress` (multipart: activity_id, stage, latitude, longitude, gps_accuracy, captured_at, remarks, images[]), offline queue.
- Captures Before / Ongoing / Completed stage photos with device GPS and syncs queued captures when online. Duplicate stage submissions are rejected server-side.

**Inspection (assigned officers)**
- Endpoints: `/mobile/dashboard`, `/mobile/inspections`, `/mobile/inspections/{id}`, `/mobile/inspections/{id}/accept`, `/mobile/inspections/{id}/start`, `/mobile/inspections/{id}/submit` (multipart), plus shared detail data from the inspection detail endpoint.
- Enforces assignment acceptance, GPS proximity (≤ 1 km) and accuracy (≤ 500 m), supports offline report queue and resubmission after "Returned".

## 6. Workflow design

```
Activity: Draft -> Submitted -> Plan Approved -> Technical Approved -> Administrative Approved
          -> Work Ongoing -> Work Completed -> Inspection Pending -> Inspection Completed
          -> Final Bill Submitted -> Payment Processed
Supplementary plan: Draft -> Submitted -> SD Approved -> Block Approved -> District Approved
          (Block step optional) -> merge approved items as Plan Approved activities
Inspection request: Pending Assignment -> Pending -> Accepted -> In Progress -> Completed
          -> Approved | Returned (resubmit) | Rejected (activity back to Work Completed)
Progress stage: captures at Before/Ongoing/Completed; authoritative verification by Block/competent role
          (verify / reject -> returns to Work Ongoing / publish / unpublish for portal)
```

Every transition writes an audit log and optional notification; approval actions accept remarks and (where applicable) documents.

## 7. Security design

- Role + jurisdiction authorisation on every protected route (server-side source of truth); UI gates are convenience only.
- Sanctum bearer tokens, hashed passwords (bcrypt), login throttling, disabled-user check, token revocation on logout.
- Validation of all inputs; file type/size checks; authenticated, scoped document downloads; generated filenames.
- Audit trail for logins, creates, updates, approvals, downloads, assignments and user changes.
- Recommended production hardening: HTTPS/HSTS, `APP_DEBUG=false`, CORS restricted to the SPA origin (`FRONTEND_URL`), database user with least privilege, regular backups, server-level rate limiting, and removal of `android:usesCleartextTraffic` from mobile release builds.

## 8. Directory structure

```
gp-smms/
├── README.md
├── docs/                              SRS, ARCHITECTURE, DATABASE, API, USER_GUIDE, DEPLOYMENT
├── scripts/                           php.sh, mysql.sh, api-smoke.mjs (local runtime helpers)
├── backend/                           Laravel 12
│   ├── app/
│   │   ├── Http/Controllers/Api/*.php
│   │   ├── Http/Middleware/
│   │   ├── Services/
│   │   └── Models/
│   ├── bootstrap/app.php
│   ├── config/ (app.php, gp.php, cors.php, sanctum.php, ...)
│   ├── database/
│   │   ├── migrations/                base + 2026_01_01_000100_create_gp_smms_schema.php
│   │   └── seeders/                   DatabaseSeeder + domain seeders
│   ├── public/                        index.php, images/, demo/, uploads/
│   ├── resources/views/pdf/           work_order, form36, report, raw, supplementary_template
│   ├── routes/api.php
│   └── storage/app/public/            uploaded documents and photos
├── frontend/                          React SPA
│   ├── src/{lib,context,components,pages}/
│   ├── src/App.tsx, main.tsx, index.css
│   ├── vite.config.ts, tailwind.config.js, tsconfig.json, package.json
│   └── .env.example
├── mobile/
│   ├── geotrack/                      pubspec.yaml, lib/main.dart, README.md
│   └── inspection/                    pubspec.yaml, lib/main.dart, README.md
└── .runtime/                          local test runtime logs/artifacts (not for production)
```

## 9. Extensibility

- New states/approvals extend the status engine and `status_transitions`.
- New report types are added to `PublicController::REPORT_TYPES`/report metadata and the portal tab list.
- Mobile apps share the same REST API; additional modules can be added as new controllers under `Api`.
- Queues/cache can be switched to Redis/database via `.env` without code changes.

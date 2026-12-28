# Software Requirements Specification (SRS) — GP-SMMS

Version 1.0 · Development / test build · 24 December 2026

## 1. Introduction

### 1.1 Purpose
GP-SMMS (Gram Panchayat Scheme Management System) is a web-and-mobile platform for the Panchayats and Rural Development Department, Government of West Bengal. It supports the full life cycle of Gram Panchayat (GP) scheme activities: planning, approvals, implementation, geo-tagged physical progress, inspection, fund management, public disclosure and reporting.

### 1.2 Scope
In scope:
- Role-based web application for seven officer roles with jurisdiction enforcement.
- Public portal with GP-wise disclosure and downloadable reports.
- PDF, Excel and ZIP generation for approvals, work orders, bills and reports.
- Two Android applications: GeoTrack (GP staff progress capture) and Inspection (assigned inspection officers).
- Audit logging and notifications.

Out of scope for this version: online payment gateway integration, Aadhaar/e-KYC, SMS/email gateway integration (mail is logged), GIS map rendering, offline-first web app, and integration with live state government databases.

### 1.3 Definitions
| Term | Meaning |
|---|---|
| GP | Gram Panchayat |
| Sansad | GP constituency / ward |
| Activity | A scheme work taken up in the annual or supplementary plan |
| FY | Financial year, e.g. 2026-27 |
| GeoTrack | Mobile app used by GP staff to capture geo-tagged progress stages |
| Inspection User | Officer assigned to conduct field inspection of completed works |
| SD | Sub-Division |

### 1.4 Development/test data notice
All seeded jurisdictions, users, activities, photographs, documents and figures are dummy test data. The system must display a clear "test data / not an official government record" marker in this build. Real deployment requires replacing seed data and the helpdesk/leadership content with verified official information.

## 2. Overall description

### 2.1 Users and roles
1. **Super Admin** — full state-wide access, user management, system settings and inspection thresholds, all modules.
2. **State Admin** — state-wide read and approval/report access across districts; no user administration by default unless permitted by the role gates.
3. **District Admin** — all blocks/GPs in the district; district-level supplementary approvals, monitoring and reports.
4. **Sub-Division Admin** — blocks/GPs in the sub-division; first-level supplementary approval, inspection review.
5. **Block Admin** — GPs in the block; plan verification, work orders, inspection request generation and assignment, supplementary approval.
6. **GP Admin** — own GP only; profile, budgets, activities, supplementary plans, progress, funds, final bills.
7. **Inspection User** — only inspections assigned to the officer; read-only elsewhere in the web portal, full workflow in the Inspection app.

### 2.2 Operating environment
- Server: Linux (production) or Windows (development), PHP 8.2+ (8.4 supported), MySQL 8+, web server (Nginx/Apache/IIS), Composer 2, Node.js 20+ for building the frontend.
- Clients: modern desktop browsers; Android 7.0+ for mobile apps.
- Backend exposes JSON over HTTPS under `/api`; bearer tokens via Laravel Sanctum.

### 2.3 Assumptions and dependencies
- One GP can have multiple Sansads and staff.
- A GP belongs to exactly one Block, one Sub-Division, one District, one State.
- Inspection requests require an eligible assigned officer; joint inspection (Block + SD) is supported.
- Document uploads are stored on the server filesystem under `backend/storage/app/public` and exposed through `backend/public/uploads` (or storage link).

## 3. Functional requirements

### 3.1 Authentication and account
- FR-AUTH-1: Sign in with email/official ID and password; token issued on success; login attempts throttled.
- FR-AUTH-2: Show current user name, designation, office, mobile, email, role; profile and password change available.
- FR-AUTH-3: Logout revokes the current token. Disabled users cannot sign in.
- FR-AUTH-4: Password reset by administrators; users are forced to use a strong password (minimum 8 characters as enforced by validation).
- FR-AUTH-5: Login history recorded.

### 3.2 Jurisdiction and access control
- FR-ACL-1: Every list, detail, download and write endpoint restricts records to the actor's jurisdiction (state, district, sub-division, block, GP, or assigned inspections).
- FR-ACL-2: Role gates apply to both menu and API. Unauthorised actions return HTTP 403 with a message.
- FR-ACL-3: Inspection users have read-only access to inspection data in the web portal and cannot modify GP records.

### 3.3 GP profile
- FR-GP-1: GP admin edits GP contact details (address, phone, email, Pradhan/Secretary details).
- FR-GP-2: CRUD for Sansads, Sansad members and GP staff.
- FR-GP-3: Higher officers view GP profiles within their jurisdiction.

### 3.4 Budgets
- FR-BUD-1: CRUD budgets per GP, FY, fund and scheme head with opening, receipt, expenditure and balance figures.
- FR-BUD-2: Generate Form 36 (budget utilisation) PDF.

### 3.5 Annual plan and activities
- FR-ACT-1: Create/edit/delete draft activities with FY, fund, Sansad, name, description, scheme category, estimated amount, location, latitude/longitude, beneficiary details, technical details and supporting documents.
- FR-ACT-2: Submit activities for approval; draft or rejected records can be edited; records under approval or later are locked.
- FR-ACT-3: Abandon an activity with reason and date; abandoned records are retained and shown separately.
- FR-ACT-4: Show status timeline and documents for each activity.
- FR-ACT-5: Export activity list to Excel.

### 3.6 Plan approval
- FR-APR-1: Competent authority (Block/Sub-Division/District/State as applicable) views submitted activities and approves them in bulk with approval date, remarks and an approval document upload.
- FR-APR-2: Bulk approval generates an approval record per activity and updates status to Plan Approved.
- FR-APR-3: Download annual plan PDF for a GP/FY.

### 3.7 Supplementary plans
- FR-SUP-1: GP creates a supplementary plan listing abandoned activities and proposed new items (name, fund, estimated amount, justification).
- FR-SUP-2: Upload supporting documents; submit plan.
- FR-SUP-3: Approval chain: Sub-Division → Block → District. Block step may be bypassed by configuration/action when required.
- FR-SUP-4: Each authority can approve or reject with remarks; bulk approval supported.
- FR-SUP-5: On final approval, approved items are created as activities (Plan Approved) and linked to the supplementary plan.
- FR-SUP-6: Download supplementary plan template/PDF.

### 3.8 Technical and administrative approvals
- FR-TEC-1: Technical authority records technical approval (or rejection) with remarks, date and document.
- FR-TEC-2: Administrative approval records administrative approval, sanction number/date and document; generates Work Order number and record.
- FR-TEC-3: Status engine moves activity to Technical Approved / Administrative Approved (Work Order issued).

### 3.9 Work orders
- FR-WO-1: List and view work orders with PDF download.
- FR-WO-2: Bulk download work orders as ZIP.

### 3.10 Physical progress (GeoTrack and web)
- FR-PRG-1: Record three stages — Before, Ongoing, Completed — each with capture date, latitude, longitude, GPS accuracy, remarks and geotagged photographs.
- FR-PRG-2: Mobile app may queue stages offline and sync later; server records pending_sync where applicable and rejects duplicate stage entries.
- FR-PRG-3: When all three stages are present the activity becomes eligible for Work Completed; Block/competent authority verifies, rejects or accepts.
- FR-PRG-4: Progress records can be published or unpublished for public disclosure.
- FR-PRG-5: Public portal shows published stage photographs with capture date and GPS verification state.

### 3.11 Inspections
- FR-INS-1: "Ready for inspection" list shows Work Completed activities requiring inspection, based on configurable thresholds.
- FR-INS-2: Generate inspection request with type, priority, due date and eligible officers.
- FR-INS-3: Assign one or more eligible officers (Block and/or Sub-Division).
- FR-INS-4: Assigned officer accepts the request.
- FR-INS-5: Officer starts inspection on mobile only within 1 km of worksite coordinates, with GPS accuracy ≤ 500 m; records GPS position, date, remarks.
- FR-INS-6: Officer submits report: result (Satisfactory, Unsatisfactory, Work partially completed, Work completed, Discrepancy found, Further verification required), recommendation (Submit, Recommend approval, Recommend rejection, Return for clarification), observations (min 5 characters), remarks, up to 3 photos. Submission requires accepted assignment and GPS within 1 km.
- FR-INS-7: Competent authority reviews submitted report: approve, reject, or return with mandatory remarks for reject/return.
- FR-INS-8: Approval moves activity to Inspection Completed; rejection returns activity to Work Completed for a fresh request; return lets the officer edit and resubmit.
- FR-INS-9: Inspection history, review remarks and documents are retained and shown in the web portal.

### 3.12 Funds and finance
- FR-FIN-1: Fund master (e.g., FC-15, SFC, MGNREGA, PMGSY) with opening balances per FY/GP.
- FR-FIN-2: Record fund receipts (date, amount, source, reference, document).
- FR-FIN-3: Record fund allocations to activities.
- FR-FIN-4: Final bill submission by GP with bill details, measurements and supporting document; generates printable bill/PDF.
- FR-FIN-5: Payment processing by competent authority with payment reference/date; activity moves to Payment Processed.
- FR-FIN-6: Financial ledger/transaction history per activity and GP.

### 3.13 Public portal
- FR-PUB-1: Public home page with state leadership (Chief Minister, Minister PRD, Minister of State) with photographs and credits; state-level statistics; featured schemes; completed works; notices; process explanation.
- FR-PUB-2: Portal selectors: district → block → GP → financial year.
- FR-PUB-3: 11 tabs (overview and disclosure categories) that update from the public API for the selection.
- FR-PUB-4: Downloadable public PDF reports: `action_plan`, `annual_plan`, `supplementary_plan`, `activity_progress`, `fund_receipt`, `financial_statement`, `expenditure`, `work_order`, `sansad_wise`, `inspection`, `public_reports` (11 types).
- FR-PUB-5: Public activity verification page by activity/verification ID showing status and geo-tagged progress.
- FR-PUB-6: All public documents carry a test-data disclaimer in this build.

### 3.14 Users, settings, audit and notifications
- FR-ADM-1: Super Admin (and permitted roles) creates users with role and jurisdiction, edits, enables/disables, resets passwords.
- FR-ADM-2: Bulk user validation and bulk import from a spreadsheet/CSV template.
- FR-ADM-3: Configure inspection thresholds, due days and related system settings.
- FR-ADM-4: Audit log records significant creates, updates, approvals, downloads and logins with actor, action, module, description, old/new values, IP and time.
- FR-ADM-5: In-app notifications for workflow events, mark read / mark all read.

### 3.15 Documents, exports and reports
- FR-DOC-1: Upload PDF/JPG/PNG/DOC/XLS files with size/type validation; download through authenticated endpoints with jurisdiction checks.
- FR-DOC-2: Excel exports for activities and other lists (`.xlsx`).
- FR-DOC-3: PDF generation for annual plan, supplementary plan/template, work order, Form 36, final bill and reports.
- FR-DOC-4: ZIP archives for bulk work orders/ZIP downloads.

## 4. Workflow states

Primary activity statuses:
`Draft` → `Submitted` → `Plan Approved` → `Technical Approved` → `Administrative Approved` → `Work Ongoing` → `Work Completed` → `Inspection Pending` → `Inspection Completed` → `Final Bill Submitted` → `Payment Processed`.
Exception states: `Abandoned` (with record), `Technical Rejected`, `Administratively Rejected`, progress `Rejected` (returns to Work Ongoing), inspection `Rejected` (returns to Work Completed).

Inspection request statuses: `Pending Assignment`, `Pending`, `Accepted`, `In Progress`, `Completed`, `Approved`, `Returned`, `Rejected`.
Inspection report statuses: `Submitted`, `Approved`, `Returned`, `Rejected`.

## 5. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-SEC-1 | Passwords hashed with bcrypt (cost 12 in production). API tokens via Laravel Sanctum; bearer token required for protected endpoints. |
| NFR-SEC-2 | Server-side validation with Laravel validators; mass assignment limited to explicit fields; parameterised queries through query builder/Eloquent. |
| NFR-SEC-3 | Jurisdiction and role checks enforced server-side on every protected endpoint. |
| NFR-SEC-4 | Audit logging of security- and workflow-relevant events. |
| NFR-SEC-5 | Production must use HTTPS, `APP_DEBUG=false`, strong DB password, restricted CORS origin, and protected `.env`/storage. |
| NFR-PERF-1 | Lists paginated or limited; indexes on GP, status, FY, fund, name and foreign keys; target response under 1 s for typical GP lists on a 2 vCPU server. |
| NFR-REL-1 | Workflow transitions and inspection approval run in database transactions. |
| NFR-USE-1 | Responsive government-style UI with English labels, role-based sidebar, keyboard-accessible forms, visible validation messages. |
| NFR-COMP-1 | Runs on PHP 8.2–8.4, MySQL 8.x, modern evergreen browsers, Android 7+. |
| NFR-DATA-1 | All times stored in UTC/application timezone, displayed with date/time; money stored as DECIMAL(14,2), coordinates DECIMAL(10,7). |
| NFR-MAINT-1 | Clear monorepo layout, documented APIs, seeded demo data, and an API smoke script for regression checks. |

## 6. Constraints and risks
- Leadership names/photos and helpdesk details are sample content and must be verified before production.
- Local development runtime here used portable PHP/MySQL binaries; production should use system packages/containers as in `DEPLOYMENT.md`.
- Mobile apps depend on device GPS, camera and network; offline reports sync only when the server is reachable.
- No SMS/email gateway is configured; notifications are in-app only.

## 7. Acceptance criteria (test-build)
1. All 7 roles can sign in with sample accounts and see only their jurisdiction.
2. End-to-end flow works via UI/API: create activity → submit → approve → technical → administrative → work order → three progress stages → inspection request/assign/accept/start/submit/approve → final bill → payment.
3. Supplementary plan reaches final approval and creates activities.
4. Public portal lists and downloads all 11 reports for a selected GP and FY.
5. API smoke script reports 66 passed, 0 failed on a fresh seed.
6. Frontend builds with `npm run build`; mobile sources are complete with build instructions.

## 8. Document index
- `ARCHITECTURE.md` — system architecture and design
- `DATABASE.md` — ER model and tables
- `API.md` — endpoints
- `USER_GUIDE.md` — operations by role
- `DEPLOYMENT.md` — Linux, Windows, APK and backup
- Root `README.md` — overview, accounts, quick start, verification status

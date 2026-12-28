# API Reference — GP-SMMS

Base URL (development): `http://127.0.0.1:8000/api`
All requests and responses use JSON unless a file download is requested. Send `Accept: application/json`. Protected routes require `Authorization: Bearer <token>`.

## 1. Authentication

### POST /api/auth/login
Request:
```json
{ "login": "gp.srirampur@wb.gov.in", "password": "Wb@123456", "device_name": "GP-SMMS-Web" }
```
`login` accepts the official email or login ID. Response:
```json
{
  "token": "1|xxxxxxxx...",
  "user": { "id": 10, "name": "...", "email": "gp.srirampur@wb.gov.in", "role": "gp_admin", "role_name": "GP Admin", "designation": "...", "office_name": "...", "gp_id": 1, ... }
}
```
Errors: 422 validation, 401 invalid credentials, 403 disabled account, 429 throttle (60 requests/minute per IP on login; 600 requests/minute per IP on other API routes).

### GET /api/auth/me
Returns the current user, role, jurisdiction, permissions/menu flags. Use after app start to validate a stored token.

### POST /api/auth/logout
Revokes the current token.

### POST /api/auth/change-password
Body: `current_password`, `password`, `password_confirmation`.

### Common error format
```json
{ "message": "The given data was invalid.", "errors": { "name": ["The name field is required."] } }
```
HTTP 401 = missing/invalid token; 403 = role or jurisdiction denied; 404 = record not found or outside jurisdiction; 422 = validation/business-rule error.

## 2. Public endpoints (no token)

| Method | Path | Description |
|---|---|---|
| GET | `/public/home` | Leadership (CM, Minister PRD, MoS with photo URLs and source credits), state stats, schemes, recent works, notices, workflow |
| GET | `/public/meta` | Districts, blocks, GPs, financial years, funds for selectors |
| GET | `/public/gp/{gpId}/summary` | GP overview for a financial year (`?financial_year_id=`) |
| GET | `/public/gp/{gpId}/contact` | GP contact, Sansad-wise profile and staff |
| GET | `/public/gp/{gpId}/action-plan` | Action plan items |
| GET | `/public/gp/{gpId}/activities` | Approved activities |
| GET | `/public/gp/{gpId}/progress` | Published geo-tagged progress with photo URLs |
| GET | `/public/gp/{gpId}/funds` | Fund receipts and allocations disclosed |
| GET | `/public/gp/{gpId}/sansads` | Sansad-wise summary |
| GET | `/public/gp/{gpId}/financial` | Financial statement and expenditure |
| GET | `/public/gp/{gpId}/work-orders` | Work orders issued |
| GET | `/public/gp/{gpId}/inspections` | Inspection status summary |
| GET | `/public/gp/{gpId}/supplementary` | Supplementary plans |
| GET | `/public/gp/{gpId}/reports` | Available report list for the GP |
| GET | `/public/gp/{gpId}/reports/{type}/download?financial_year_id={fyId}` | Download a public PDF report |
| GET | `/public/verify/{verificationId}` | Verify an activity record (status, GP, work order, progress images) |

Report `type` values (11): `action_plan`, `annual_plan`, `supplementary_plan`, `activity_progress`, `fund_receipt`, `financial_statement`, `expenditure`, `work_order`, `sansad_wise`, `inspection`, `public_reports`.

## 3. Shared authenticated endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/options` | Jurisdiction-scoped dropdown options (districts, blocks, GPs, FYs, funds, sansads, roles, etc.) |
| GET | `/settings` | System settings and inspection thresholds |
| PUT | `/settings` | Update settings: inspection thresholds and `geo_fence_meters` (50–5000, Super/State Admin) |
| GET | `/notifications` | Notifications for current user; `?unread=1` supported |
| POST | `/notifications/{id}/read` | Mark one read |
| POST | `/notifications/read-all` | Mark all read |
| GET | `/documents/{id}/download` | Download an uploaded document (jurisdiction-scoped) |
| GET | `/dashboard` | Role-aware dashboard KPIs and chart series (non-inspectors) |

## 4. Users, roles, audit

| Method | Path | Access / Description |
|---|---|---|
| GET | `/users` | List users in actor's jurisdiction (Super/State/District/SD/Block as permitted) |
| POST | `/users` | Create user with role and jurisdiction |
| PUT | `/users/{id}` | Update user |
| POST | `/users/{id}/toggle` | Enable/disable user |
| POST | `/users/{id}/reset-password` | Reset password |
| GET | `/users/roles` | Roles and jurisdiction options |
| GET | `/users/logs` | Audit log entries (paged, filterable) |
| GET | `/users/bulk-template` | CSV/XLSX template for bulk user import |
| POST | `/users/bulk-import` | Validate and import users in bulk |

Access to user write endpoints is limited to `super_admin`, `state_admin`, `district_admin`, `subdivision_admin`, `block_admin` with jurisdiction checks.

## 5. GP profile

| Method | Path | Description |
|---|---|---|
| GET | `/gp-profile/{gpId?}` | GP profile with Sansads, members, staff |
| PUT | `/gp-profile/{gpId}` | Update GP contact details |
| POST | `/sansads` | Create Sansad |
| PUT / DELETE | `/sansads/{id}` | Update / delete Sansad |
| POST | `/sansads/{id}/members` | Add Sansad member |
| PUT / DELETE | `/sansad-members/{id}` | Update / delete member |
| POST | `/staff` | Add staff |
| PUT / DELETE | `/staff/{id}` | Update / delete staff |

## 6. Budgets

| Method | Path | Description |
|---|---|---|
| GET | `/budgets?gp_id=&financial_year_id=` | List budgets |
| POST | `/budgets` | Create budget line |
| PUT / DELETE | `/budgets/{id}` | Update / delete |
| GET | `/budgets/form36/{gpId}/{fyId}` | Form 36 PDF |

## 7. Activities and plan approval

| Method | Path | Description |
|---|---|---|
| GET | `/activities` | List activities with filters (`gp_id`, `financial_year_id`, `status`, `fund_id`, `search`, etc.) |
| POST | `/activities` | Create draft activity |
| GET | `/activities/{id}` | Activity detail with documents, approvals, status timeline, progress, inspections |
| PUT | `/activities/{id}` | Update editable activity |
| DELETE | `/activities/{id}` | Delete draft activity |
| POST | `/activities/{id}/submit` | Submit draft for approval |
| POST | `/activities/{id}/abandon` | Abandon with reason/date |
| GET | `/activities/export` | Excel export of activities |
| GET | `/activities/pending` | Submitted activities pending approval |
| GET | `/activities/approved` | Approved activities |
| POST | `/activities/approve` | Bulk approve: `activity_ids[]`, `approval_date`, `remarks`, `document` (file) |
| GET | `/activities/{id}/work-order-pdf` | Work order PDF for the activity |

## 8. Supplementary plans

| Method | Path | Description |
|---|---|---|
| GET | `/supplementary` | List supplementary plans in scope |
| POST | `/supplementary` | Create plan for GP/FY with reason/title |
| GET | `/supplementary/available-abandoned` | Abandoned activities available for inclusion |
| GET | `/supplementary/{id}` | Plan detail with items, approvals, documents |
| PUT | `/supplementary/{id}` | Update header/reason |
| POST | `/supplementary/{id}/items` | Add abandoned or new item |
| DELETE | `/supplementary/{id}/items/{itemId}` | Remove item |
| POST | `/supplementary/{id}/documents` | Upload supporting document |
| GET | `/supplementary/{id}/template-pdf` | Download plan/template PDF |
| POST | `/supplementary/{id}/submit` | Submit plan for approval |
| POST | `/supplementary/{id}/subdivision-action` | Sub-Division approve/reject: `action`, `remarks` |
| POST | `/supplementary/{id}/block-action` | Block approve/reject (supports bypass) |
| POST | `/supplementary/{id}/district-action` | District approve/reject; final approval creates activities |
| POST | `/supplementary/bulk-approve` | Bulk action at the actor's level |

## 9. Implementation (technical, administrative, progress, work orders)

| Method | Path | Description |
|---|---|---|
| GET | `/implementation/technical` | Activities pending technical approval |
| POST | `/implementation/technical/{activityId}` | Technical action: `status` (approve/reject), `remarks`, `approval_date`, optional `document` |
| GET | `/implementation/administrative` | Activities pending administrative approval |
| POST | `/implementation/work-order/{activityId}` | Administrative approval + work order: sanction details, work order date/amount/agency, optional `document` |
| GET | `/implementation/progress` | Physical progress records for verification/publication (`status`, `gp_id`, `activity_id`, etc.) |
| POST | `/implementation/progress/{progressId}/review` | Verify / reject / publish / unpublish progress according to allowed action |
| GET | `/implementation/work-orders` | List work orders |
| POST | `/implementation/work-orders/zip` | ZIP download for selected work orders: `activity_ids[]` or `work_order_ids[]` |

## 10. Finance

| Method | Path | Description |
|---|---|---|
| GET / POST | `/finance/funds` | List / create fund master entries |
| PUT | `/finance/funds/{id}` | Update fund |
| GET / POST | `/finance/receipts` | List / record receipt (date, amount, source, reference, optional document) |
| DELETE | `/finance/receipts/{id}` | Delete receipt |
| GET / POST | `/finance/allocations` | List / allocate funds to an activity |
| DELETE | `/finance/allocations/{id}` | Delete allocation |
| GET | `/finance/stage` | Activities at Final Bill Submitted / Payment Pending / Payment Processed |
| POST | `/finance/activities/{activityId}/final-bill` | Submit final bill (number, date, amount, measurements, document) |
| POST | `/finance/activities/{activityId}/payment` | Process payment (date, amount, mode, reference, remarks) |
| GET | `/finance/history` | Ledger / transaction history |

## 11. Inspections — web

| Method | Path | Access / Description |
|---|---|---|
| GET | `/inspections` | List inspection requests (role/jurisdiction scoped; inspector sees assigned only) |
| GET | `/inspections/ready` | Work Completed activities ready for inspection |
| POST | `/inspections/generate` | Generate request: `activity_id`, `inspection_type`, `priority`, `due_date`, `remarks` |
| GET | `/inspections/{id}` | Detail: `request`, `activity`, `gp`, `work_order`, `technical`, `progress`, `documents`, `thresholds`, `allowed_results`, `allowed_recommendations` |
| POST | `/inspections/{id}/assign` | Assign officers: `officers[]` / officer ids with role in inspection (Block/SD admins, District/State/Super as permitted) |
| POST | `/inspections/{id}/review` | Review submitted report: `action` = `approve` \| `reject` \| `return`, `remarks` (required for reject/return) |

## 12. GeoTrack mobile API (`role: gp_admin, super_admin`)

| Method | Path | Description |
|---|---|---|
| GET | `/geo/dashboard` | `{ total_assigned, before_pending, ongoing_pending, completion_pending, completed, pending_sync, server_time, gp: { id, name, code } }` |
| GET | `/geo/activities` | Assigned activities with `stages_done`, `next_stage`, work order fields |
| GET | `/geo/activities/{activityId}/history` | `{ data: [ ...progress with images... ] }` |
| POST | `/geo/progress` | Multipart upload: `activity_id`, `stage` (Before/Ongoing/Completed), `latitude`, `longitude`, `gps_accuracy`, `captured_at`, `remarks`, `images[]`; optional offline/sync fields. Rejects duplicate stage, validates GPS and images |

## 13. Inspection mobile API (`role: inspection_user`)

| Method | Path | Description |
|---|---|---|
| GET | `/mobile/dashboard` | `{ new, pending, accepted, completed, returned, officer, server_time }` |
| GET | `/mobile/inspections?status=` | Assigned inspections list `{ data: [...] }` |
| GET | `/mobile/inspections/{id}` | Same detail shape as web `GET /inspections/{id}` |
| POST | `/mobile/inspections/{id}/accept` | Accept assignment; status becomes Accepted |
| POST | `/mobile/inspections/{id}/start` | Start inspection: `inspection_date`, `latitude`, `longitude`, `gps_accuracy`, `observations`, `remarks`; must be accepted, within 1 km of worksite, accuracy ≤ 500 m |
| POST | `/mobile/inspections/{id}/submit` | Submit report (multipart): `inspection_date`, `latitude`, `longitude`, `gps_accuracy`, `result`, `recommendation`, `observations` (min 5 chars), `remarks`, `images[]` (up to 3; jpg/jpeg/png/webp; max 5 MB each). Also used to resubmit a Returned report |

Result values: `Satisfactory`, `Unsatisfactory`, `Work partially completed`, `Work completed`, `Discrepancy found`, `Further verification required`.
Recommendation values: `Submit`, `Recommend approval`, `Recommend rejection`, `Return for clarification`.

## 14. Quick cURL examples

```bash
BASE=http://127.0.0.1:8000/api

# Login
TOKEN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"login":"gp.srirampur@wb.gov.in","password":"Wb@123456"}' | jq -r .token)

# Dashboard / activities
curl -s $BASE/dashboard -H "Authorization: Bearer $TOKEN" -H 'Accept: application/json'
curl -s "$BASE/activities?status=Submitted" -H "Authorization: Bearer $TOKEN" -H 'Accept: application/json'

# Public home and report download (PDF)
curl -s $BASE/public/home
curl -s -o annual_plan.pdf "$BASE/public/gp/1/reports/annual_plan/download?financial_year_id=3"
```

An end-to-end automated check of 66 API calls is available at `scripts/api-smoke.mjs` (run on a freshly seeded database).

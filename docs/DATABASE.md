# Database — GP-SMMS (MySQL 8)

Database name (development): `gp_smms` · charset `utf8mb4` · collation `utf8mb4_unicode_ci` · engine InnoDB.

Schema source of truth:
- `backend/database/migrations/0001_01_01_000000_create_users_table.php` (users, password_reset_tokens, sessions)
- `backend/database/migrations/2026_01_01_000100_create_gp_smms_schema.php` (all GP-SMMS domain tables and alterations)
- `backend/database/migrations/*` for cache, jobs, personal_access_tokens (Laravel framework tables)

There are **50 GP-SMMS domain tables** plus 5 framework tables. All records in the seeded database are dummy test data.

## 1. Entity-relationship overview

```mermaid
erDiagram
    STATES ||--o{ DISTRICTS : has
    DISTRICTS ||--o{ SUBDIVISIONS : has
    SUBDIVISIONS ||--o{ BLOCKS : has
    BLOCKS ||--o{ GRAM_PANCHAYATS : has
    ROLES ||--o{ USER_ROLES : grants
    USERS ||--o{ USER_ROLES : has
    USERS ||--o{ USER_OFFICES : posted
    USERS ||--o{ AUDIT_LOGS : performs
    USERS ||--o{ LOGIN_HISTORY : logs
    FINANCIAL_YEARS ||--o{ ACTIVITIES : covers
    FUNDS ||--o{ ACTIVITIES : finances
    GRAM_PANCHAYATS ||--o{ GP_PROFILES : has
    GRAM_PANCHAYATS ||--o{ SANSADS : has
    SANSADS ||--o{ SANSAD_MEMBERS : has
    GRAM_PANCHAYATS ||--o{ STAFF : employs
    GRAM_PANCHAYATS ||--o{ BUDGETS : prepares
    GRAM_PANCHAYATS ||--o{ ACTIVITIES : implements
    GRAM_PANCHAYATS ||--o{ SUPPLEMENTARY_PLANS : submits
    SANSADS ||--o{ ACTIVITIES : contains
    ACTIVITIES ||--o{ ACTIVITY_DOCUMENTS : attaches
    DOCUMENTS ||--o{ ACTIVITY_DOCUMENTS : linked
    ACTIVITIES ||--o{ ACTIVITY_APPROVALS : approved
    ACTIVITIES ||--o{ STATUS_TRANSITIONS : logs
    ACTIVITIES ||--o{ ABANDONED_ACTIVITIES : abandoned
    ACTIVITIES ||--o{ TECHNICAL_APPROVALS : appraised
    ACTIVITIES ||--o{ ADMINISTRATIVE_APPROVALS : sanctioned
    ACTIVITIES ||--o{ WORK_ORDERS : issued
    ACTIVITIES ||--o{ PHYSICAL_PROGRESS : measured
    PHYSICAL_PROGRESS ||--o{ PROGRESS_IMAGES : evidences
    ACTIVITIES ||--o{ INSPECTION_REQUESTS : inspected
    INSPECTION_REQUESTS ||--o{ INSPECTION_ASSIGNMENTS : assigned
    INSPECTION_REQUESTS ||--o{ INSPECTIONS : reports
    INSPECTIONS ||--o{ INSPECTION_REMARKS : reviewed
    INSPECTIONS ||--o{ INSPECTION_DOCUMENTS : evidences
    SUPPLEMENTARY_PLANS ||--o{ SUPPLEMENTARY_ITEMS : lists
    SUPPLEMENTARY_PLANS ||--o{ SUPPLEMENTARY_APPROVALS : approved
    ACTIVITIES ||--o{ FUND_RECEIPTS : receives
    ACTIVITIES ||--o{ FUND_ALLOCATIONS : allocated
    ACTIVITIES ||--o{ FINAL_BILLS : billed
    FINAL_BILLS ||--o{ PAYMENTS : paid
    ACTIVITIES ||--o{ FINANCIAL_TRANSACTIONS : ledger
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ DOCUMENTS : uploads
```

## 2. Table reference

### 2.1 Identity, access and geography
| Table | Key columns | Notes |
|---|---|---|
| `roles` | id, name, display_name, description | 7 seeded roles |
| `permissions`, `role_permissions` | role_id, permission_id | Granular permission catalogue |
| `states` | id, name, code | West Bengal |
| `districts` | id, state_id, name, code, lgd_code | Purba Medinipur, Hooghly (sample) |
| `subdivisions` | id, district_id, name, code | Tamluk, Arambagh (sample) |
| `blocks` | id, subdivision_id, name, code | Tamluk, Matangini, Arambagh (sample) |
| `gram_panchayats` | id, block_id, name, code, lgd_code, latitude, longitude | 6 sample GPs |
| `users` | id, name, email, login_id, password, designation, mobile, office_name, role_id, is_active, ... | Sanctum `HasApiTokens`; bcrypt password |
| `user_roles` | user_id, role_id | Role assignment |
| `user_offices` | user_id, office_type, office_id, designation | Jurisdiction posting |
| `password_reset_tokens`, `sessions` | standard Laravel | Auth support |
| `login_history` | user_id, ip_address, user_agent, logged_in_at | Login audit |
| `audit_logs` | user_id, action, module, description, auditable_type, auditable_id, old_values, new_values, ip_address, user_agent, created_at | Workflow/security audit |
| `personal_access_tokens` | tokenable, name, token, abilities, expires_at | Sanctum bearer tokens |

### 2.2 Configuration and content
| Table | Key columns | Notes |
|---|---|---|
| `financial_years` | id, name, start_date, end_date, is_active | e.g. 2026-27 (id 3), 2025-26 (id 2) |
| `funds` | id, name, code, description | FC-15, SFC, MGNREGA, PMGSY |
| `documents` | id, title, file_name, file_path, mime_type, size, doc_type, uploaded_by, ... | File metadata; actual file under storage |
| `notifications` | id, user_id, title, message, type, link, read_at | In-app notifications |
| `system_settings` | id, key, value, group | Thresholds and app settings |
| `report_publications` | id, report_type, gp_id, financial_year_id, is_published, published_at, published_by | Controls public disclosure |
| `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs` | Laravel framework | Queue/cache |

### 2.3 GP profile and planning
| Table | Key columns |
|---|---|
| `gp_profiles` | gp_id, address, phone, email, pradhan_name, pradhan_mobile, secretary_name, secretary_mobile, ... |
| `sansads` | id, gp_id, sansad_number, name, member_name, ... |
| `sansad_members` | id, sansad_id, name, designation, mobile, ... |
| `staff` | id, gp_id, name, designation, mobile, email, ... |
| `budgets` | id, gp_id, financial_year_id, fund_id, scheme_head, opening_balance, receipt_amount, expenditure_amount, balance, ... |
| `activities` | id, gp_id, financial_year_id, fund_id, sansad_id, activity_code (unique), name, description, plan_type (Annual/Supplementary), scheme_category, estimated_amount DECIMAL(14,2), location, latitude DECIMAL(10,7), longitude DECIMAL(10,7), beneficiary_details, technical_details, status, supplementary_plan_id, is_abandoned, abandoned_at, created_by |
| `activity_documents` | activity_id, document_id, doc_type |
| `activity_approvals` | activity_id, financial_year_id, approval_type, approval_date, approval_document_id, remarks, approved_by |
| `status_transitions` | activity_id, from_status, to_status, remarks, changed_by, created_at |
| `abandoned_activities` | activity_id, reason, abandoned_date, abandoned_by, replacement_item, ... |
| `supplementary_plans` | id, gp_id, financial_year_id, plan_number, title, reason, status, current_level, submitted_at, ... |
| `supplementary_items` | id, supplementary_plan_id, item_type (abandoned/new), activity_id, name, fund_id, sansad_id, estimated_amount, justification |
| `supplementary_approvals` | supplementary_plan_id, level (Sub-Division/Block/District), action, remarks, document_id, approved_by, created_at |

### 2.4 Technical, administrative and work orders
| Table | Key columns |
|---|---|
| `technical_approvals` | activity_id, status, remarks, approval_date, document_id, approved_by |
| `administrative_approvals` | activity_id, sanction_number, sanction_date, sanction_amount, remarks, document_id, approved_by |
| `work_orders` | id, activity_id, work_order_number, work_order_date, contractor/agency details, amount, document_id, issued_by, ... |

### 2.5 Physical progress
| Table | Key columns |
|---|---|
| `physical_progress` | id, activity_id, stage (Before/Ongoing/Completed), captured_at, latitude, longitude, gps_accuracy, verified_latitude, verified_longitude, status (Pending/Verified/Rejected), remarks, source (Web/Mobile), pending_sync, captured_by |
| `progress_images` | id, physical_progress_id, file_path, original_name, uploaded_at, latitude, longitude |

### 2.6 Inspections
| Table | Key columns |
|---|---|
| `inspection_requests` | id, request_number, activity_id, gp_id, inspection_type, priority, due_date, status, generated_by, ... |
| `inspection_assignments` | id, inspection_request_id, officer_id, role_in_inspection, assigned_by, accepted_at, status |
| `inspections` | id, inspection_request_id, inspected_by, inspection_date, latitude, longitude, gps_accuracy, result, recommendation, observations, remarks, status, reviewer_id, reviewed_at, review_remarks |
| `inspection_remarks` | inspection_id, remarks, remarked_by, created_at |
| `inspection_documents` | inspection_id, document_id, doc_type |

Allowed values (constants in `InspectionController`):
- Results: `Satisfactory`, `Unsatisfactory`, `Work partially completed`, `Work completed`, `Discrepancy found`, `Further verification required`.
- Recommendations: `Submit`, `Recommend approval`, `Recommend rejection`, `Return for clarification`.

### 2.7 Funds and finance
| Table | Key columns |
|---|---|
| `fund_receipts` | id, gp_id, financial_year_id, fund_id, receipt_date, amount, source, reference_no, document_id, remarks, created_by |
| `fund_allocations` | id, gp_id, financial_year_id, fund_id, activity_id, allocation_date, amount, remarks, created_by |
| `final_bills` | id, activity_id, bill_number, bill_date, bill_amount, measurements/details, document_id, status, submitted_by |
| `payments` | id, final_bill_id, activity_id, payment_date, amount, payment_mode, reference_no, remarks, processed_by |
| `financial_transactions` | id, gp_id, financial_year_id, fund_id, activity_id, transaction_type, amount, reference_type, reference_id, narration, created_at |

## 3. Important constraints and indexes

- `activities.activity_code` unique; indexes on `(gp_id, status)`, `(financial_year_id, plan_type)`, `(fund_id, status)`, `name`.
- All foreign keys use `cascadeOnDelete` for child records or `nullOnDelete` for optional actors/documents.
- Money uses DECIMAL(14,2); GPS coordinates DECIMAL(10,7); dates/timestamps standard Laravel columns (`created_at`, `updated_at`).
- Workflow integrity: status updates and approval actions run inside `DB::transaction`; status changes append to `status_transitions`.

## 4. Seed data (test)

Seeder: `backend/database/seeders/DatabaseSeeder.php` (orchestrates domain seeders).

- 1 state, 2 districts, 2 subdivisions, 3 blocks, 6 GPs (Srirampur, Nandakumar, Basudevpur, Kola, Gourhati, Tirol), 19 Sansads.
- 19 sample users across all 7 roles (see root README for the account table; password `Wb@123456`).
- 2 financial years (2025-26 id 2, 2026-27 id 3); 4 funds (FC-15 id 1, SFC id 2, MGNREGA id 3, PMGSY id 4).
- 22 approved activities in the fresh seed, budgets, fund receipts/allocations, progress stages with demo photos, work orders, inspection requests in various states, bills/payments for completed examples, notices and public report publications.
- Public home stats on fresh seed: 6 GPs, 3 blocks, 2 districts, 22 approved activities, 19 Sansads.

Reseed command:
```bash
cd backend
php artisan cache:clear
php artisan migrate:fresh --seed --force
php artisan cache:clear
```
Warning: `migrate:fresh` drops all tables. Never run it on production data.

## 5. Backup and restore

```bash
# Backup
mysqldump -u gp_smms -p --single-transaction --routines gp_smms > gp_smms_$(date +%F).sql
# Restore
mysql -u gp_smms -p gp_smms < gp_smms_2026-12-24.sql
```
Also back up `backend/storage/app/public` (uploaded documents and photos) and `backend/.env`.

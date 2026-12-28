# User Guide — GP-SMMS (development / test build)

> All names, figures, photographs and documents in this environment are sample test data. No entry is an official Government of West Bengal record.

## 1. Signing in

1. Open the web app (development: `http://localhost:3000`).
2. Select **Login** and use a sample account, or press a quick-fill role button on the login page. Password for all samples: `Wb@123456`.
3. After sign-in you reach **/admin**, the role-specific dashboard with KPI cards and charts.
4. The top bar shows the State emblem, app name, your office, name, designation, mobile and email, notifications (bell), profile and logout. The sidebar collapses and lists only the modules allowed for your role.
5. The footer shows the department name, copyright, application version and helpdesk details.

## 2. Public pages (no login)

- **Home (`/`)**: leadership cards for the Chief Minister, Minister for Panchayats and Rural Development, and Minister of State with photographs; state statistics; scheme highlights; recent works with progress photos; notices; process explanation.
- **Public Portal (`/portal`)**: choose District → Block → Gram Panchayat → Financial Year. Browse the 11 tabs (overview, contact, action plan, activities, progress, funds, sansads, financial, work orders, inspections, supplementary). Use the Report panel to download any of the 11 PDFs. A test-data disclaimer appears on the page and in documents.
- **Verify (`/verify/:id`)**: open a record's verification ID (shown on activities/reports) to see its GP, status, work order and published progress evidence.

## 3. GP Admin

Menu: Dashboard, GP Profile, Budgets, Activities, Approved Plans, Supplementary Plans, Progress, Work Orders, Inspections (read-only), Funds, Finance, Reports.

- **GP Profile**: edit contact details and manage Sansads, members and staff (add, edit, delete).
- **Budgets**: add budget lines per FY/fund/head; download Form 36 PDF.
- **Activities**: create draft activity with FY, fund, Sansad, name, description, scheme, estimated amount, location, latitude/longitude, beneficiary and technical details and supporting document. Submit drafts for approval. Edit or delete drafts. Abandon an activity with reason (it moves to abandoned records). Open an activity for its timeline and documents. Export the list to Excel.
- **Approved Plans**: see approved activities and download the Annual Plan PDF. Approvals are performed by higher authorities.
- **Supplementary Plans**: create a plan, select abandoned activities and add new items with justification, upload documents, download the template PDF, submit. Track approval status at Sub-Division, Block and District.
- **Progress**: view progress records; capture/upload stages as permitted; submit for verification.
- **Work Orders**: view work orders and download individual PDF or bulk ZIP.
- **Funds**: maintain fund master balances, record receipts (date, amount, source, reference, document) and allocations to activities.
- **Finance**: for activities at Work Completed / Inspection Completed stage, submit the final bill with measurements and document. View ledger history.
- **Reports**: preview and download state/GP reports as permitted.

## 4. Block Admin

- **Activities / Approved Plans**: verify submitted GP activities and approve in bulk with approval date, remarks and approval document.
- **Supplementary Plans**: approve or reject at Block level (or apply bypass where the plan does not require Block approval).
- **Technical / Administrative approvals**: record technical approval/rejection; record administrative approval and work order details for approved activities.
- **Progress**: verify, reject, publish or unpublish geo-tagged progress; reject sends the activity back to ongoing.
- **Inspections**: on **Ready for inspection**, generate a request for a Work Completed activity (type, priority, due date); assign eligible Block and/or Sub-Division inspecting officers; after submission, review the report (approve / reject / return with remarks).
- **Work Orders, Funds, Finance, Reports**: monitoring and actions within the Block.

## 5. Sub-Division and District Admins

- See and act on all Blocks/GPs in their jurisdiction.
- **Supplementary Plans**: Sub-Division is the first approval level; District is the final level and merges items into the GP plan. Bulk approval is available. Enter remarks; use Return/Reject with reasons.
- **Inspections**: assign eligible officers within jurisdiction and review submitted inspection reports.
- **Reports / Dashboard**: aggregated monitoring for the sub-division or district.

## 6. State Admin and Super Admin

- State-wide dashboard, reports and monitoring across all districts.
- **State Admin**: can review inspections, settings and reports at state level.
- **Super Admin**: additionally manages users and system settings, and has full access.
- **Users**: create users with role and jurisdiction; edit; enable/disable; reset password. Use **Bulk template** and **Bulk import** to validate and create users in bulk. Review **Audit logs** for security and workflow events.
- **Settings**: configure inspection thresholds and due-day settings used by the inspection workflow.

## 7. Inspection User

- Web login shows only **Dashboard** and **Inspections** (read-only). Use the **GP-SMMS Inspection** Android app for field work:
  1. Sign in with an inspection account.
  2. Open an assigned request and tap **Accept inspection**.
  3. Reach the worksite, tap **Start inspection with GPS** (must be within 1 km; GPS accuracy ≤ 500 m).
  4. Fill inspection date, result, recommendation, observations (min 5 characters) and remarks; attach up to 3 camera photographs; tap **Submit inspection report**.
  5. If offline, the report is saved on the device; sync it from the detail screen or dashboard when online.
  6. If the authority returns the report, edit and submit again.

## 8. GeoTrack app (GP field staff)

1. Sign in with the GP Admin account.
2. Dashboard shows assigned activities and pending stages.
3. Open a worksite, choose the stage (Before / Ongoing / Completed), capture a photograph with the camera, confirm GPS and remarks, and submit.
4. If offline, the capture is queued on the phone and can be synced from the dashboard later.
5. Duplicate stages are rejected. All three stages are needed for the activity to proceed to verification and Work Completed.

## 9. Common tasks and messages

- **"This action is not allowed for your role"** — the module is not available for your role; use the account with the right role.
- **"Record not found"** — the record is outside your jurisdiction or was deleted.
- **"Your GPS location is … m from the worksite"** — move within 1 km of the stored worksite coordinates and start again.
- **"Accept the inspection request first"** — tap Accept before Start.
- **"Report returned"** — open the request, correct observations/result and submit again.
- **Downloads**: PDFs, Excel and ZIP files open through the browser's download bar. If a popup blocker stops a download, allow downloads for the site.

## 10. Test-data reminder

Before any real use: replace seed users and data, update leadership photographs/credits and helpdesk details, use HTTPS and a strong database password, and obtain departmental approval for content and branding.

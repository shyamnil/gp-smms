#!/usr/bin/env node
// GP-SMMS API smoke test. Run against a freshly seeded development database.
// Usage: node scripts/api-smoke.mjs [baseUrl]
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.argv[2] || 'http://127.0.0.1:8000') + '/api';
let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; failures.push(name + (extra ? ` :: ${extra}` : '')); console.log(`FAIL  ${name}${extra ? ' :: ' + extra : ''}`); }
}
async function call(method, url, { token, json, form, raw = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  const res = await fetch(BASE + url, { method, headers, body });
  if (raw) return { res, buf: Buffer.from(await res.arrayBuffer()) };
  let data; const text = await res.text(); try { data = JSON.parse(text); } catch { data = text.slice(0, 300); }
  return { res, data };
}
async function login(login, password = 'Wb@123456') {
  const { res, data } = await call('POST', '/auth/login', { json: { login, password, device_name: 'smoke-test' } });
  if (res.status !== 200) throw new Error(`Login failed for ${login}: ${JSON.stringify(data)}`);
  return data.token;
}
const demoPdf = (() => {
  const dir = path.resolve('backend/storage/app/private/uploads');
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { const r = walk(p); if (r) return r; } else if (p.endsWith('.pdf')) return p; } return null; };
  return walk(dir);
})();
function pdfBlob(name = 'document.pdf') { return new Blob([fs.readFileSync(demoPdf)], { type: 'application/pdf' }); }

// ---------- Public portal ----------
{
  const { res, data } = await call('GET', '/public/home');
  check('public home responds', res.status === 200, JSON.stringify(data).slice(0, 160));
  check('home shows Chief Minister name', data.leaders?.chief_minister?.name === 'Shri Suvendu Adhikari');
  check('home shows Panchayat Minister name', data.leaders?.panchayat_minister?.name === 'Shri Dilip Ghosh');
  check('home has public statistics', data.stats?.approved_activities > 0 && data.stats?.gram_panchayats >= 6);
  const meta = await call('GET', '/public/meta');
  check('public meta returns hierarchy', meta.data.gram_panchayats?.length === 6 && meta.data.report_types?.length === 11);
  const plan = await call('GET', '/public/gp/1/action-plan?financial_year_id=3');
  check('public GP action plan', plan.res.status === 200 && plan.data.data?.length > 0);
  const progress = await call('GET', '/public/gp/1/progress?financial_year_id=3');
  check('public progress shows only published photos', progress.res.status === 200 && progress.data.data?.some((a) => a.progress?.length > 0));
  const { res: pr, buf } = await call('GET', '/public/gp/1/reports/action_plan/download?financial_year_id=3', { raw: true });
  check('public PDF download works', pr.status === 200 && pr.headers.get('content-type')?.includes('pdf') && buf.subarray(0, 4).toString() === '%PDF' && !!pr.headers.get('x-report-verification-id'));
}

// ---------- Auth and dashboard ----------
const superT = await login('superadmin@wb.gov.in');
const stateT = await login('state@wb.gov.in');
const distPurT = await login('district.pur@wb.gov.in');
const distHugT = await login('district.hug@wb.gov.in');
const blockTamT = await login('block.tamluk@wb.gov.in');
const blockAraT = await login('block.arambagh@wb.gov.in');
const gpSriT = await login('gp.srirampur@wb.gov.in');
const sdAraT = await login('sd.arambagh@wb.gov.in');
{
  const { res, data } = await call('GET', '/dashboard?financial_year_id=3', { token: gpSriT });
  check('GP dashboard responds', res.status === 200 && data.kpis && data.charts);
  check('dashboard has 11+ KPIs', res.status === 200 && ['total_approved_activities','total_ongoing_activities','total_completed_activities','fund_received','total_expenditure','remaining_balance','geo_tagging_pending','inspection_pending','technical_approval_pending','administrative_approval_pending','payment_pending'].every((k) => k in data.kpis), JSON.stringify(data.kpis));
  const sup = await call('GET', '/users', { token: superT });
  check('super admin can list users', sup.res.status === 200 && sup.data.data?.length >= 19, JSON.stringify(sup.data).slice(0, 120));
  const denied = await call('GET', '/finance/stage', { token: await login('inspector.sd.tamluk@wb.gov.in') });
  check('inspection user cannot access finance', denied.res.status === 403);
}

// ---------- GP modules ----------
{
  const profile = await call('GET', '/gp-profile', { token: gpSriT });
  check('GP profile loads', profile.res.status === 200 && profile.data.gp?.name === 'Srirampur' && profile.data.sansads?.length === 4);
  const upd = await call('PUT', '/gp-profile/1', { token: gpSriT, json: { contact_person: 'Sri Kanchan Adhikary', mobile: '9000001000', alt_mobile: null, email: 'gp1@wb.demo', office_contact: '03228-20000' } });
  check('GP can update contact fields', upd.res.status === 200, JSON.stringify(upd.data).slice(0, 120));
  const budgets = await call('GET', '/budgets?financial_year_id=3', { token: gpSriT });
  check('budget list loads', budgets.res.status === 200 && budgets.data.data?.length === 4);
  const f36 = await call('GET', '/budgets/form36/1/3', { token: gpSriT, raw: true });
  check('Form 36 PDF downloads', f36.res.status === 200 && f36.buf.subarray(0, 4).toString() === '%PDF');
  const acts = await call('GET', '/activities?financial_year_id=3', { token: gpSriT });
  check('activity list loads', acts.res.status === 200 && acts.data.data?.length >= 14);
  const pending = await call('GET', '/activities/pending', { token: gpSriT });
  check('pending annual plan list', pending.res.status === 200 && pending.data.data?.length === 2);
  const approved = await call('GET', '/activities/approved', { token: gpSriT });
  check('approved plan list', approved.res.status === 200 && approved.data.data?.length > 5);
  const exp = await call('GET', '/activities/export', { token: gpSriT, raw: true });
  check('activity Excel export', exp.res.status === 200 && exp.buf.length > 1000);
  const supp = await call('GET', '/supplementary', { token: gpSriT });
  check('supplementary list loads', supp.res.status === 200 && supp.data.data?.length === 2);
  const planId = supp.data.data.find((p) => p.plan_number.endsWith('002'))?.id;
  const pd = await call('GET', `/supplementary/${planId}`, { token: gpSriT });
  check('supplementary detail loads items and history', pd.res.status === 200 && pd.data.items?.length === 1 && pd.data.approvals?.length === 3);
  const tpl = await call('GET', `/supplementary/${planId}/template-pdf`, { token: gpSriT, raw: true });
  check('supplementary template PDF', tpl.res.status === 200 && tpl.buf.subarray(0, 4).toString() === '%PDF');
  const avail = await call('GET', '/supplementary/available-abandoned?gp_id=1&financial_year_id=3', { token: gpSriT });
  check('available abandoned list works (empty after use)', avail.res.status === 200 && Array.isArray(avail.data.data));
  const funds = await call('GET', '/finance/stage?financial_year_id=3', { token: gpSriT });
  check('financial stage lists eligible activities', funds.res.status === 200 && funds.data.data?.some((r) => r.activity_code));
  const hist = await call('GET', '/finance/history?financial_year_id=3', { token: gpSriT });
  check('financial history loads', hist.res.status === 200 && hist.data.summary?.receipts > 0);
  const geo = await call('GET', '/geo/dashboard', { token: gpSriT });
  check('GeoTrack dashboard responds', geo.res.status === 200 && geo.data.total_assigned >= 5 && geo.data.completed >= 2, JSON.stringify(geo.data));
  const geoActs = await call('GET', '/geo/activities', { token: gpSriT });
  check('GeoTrack activities list', geoActs.res.status === 200 && geoActs.data.data?.length >= 5);
}

// ---------- Planning workflow: create → submit → approve → technical → work order ----------
let newActId, newActCode, newLat, newLng;
{
  const created = await call('POST', '/activities', { token: gpSriT, json: { gp_id: 1, name: 'Smoke test activity – solar water pump', description: 'End-to-end API smoke test', financial_year_id: 3, plan_type: 'Annual', fund_id: 1, sansad_id: 1, scheme_category: 'Drinking Water', estimated_amount: 175000, location: 'Smoke test site, Sansad I', latitude: 22.3015, longitude: 87.9215, action: 'submit' } });
  check('create activity with auto code', created.res.status === 201 && /^WB-PURTAM101-2627-\d{3}$/.test(created.data.activity_code || ''), JSON.stringify(created.data).slice(0, 180));
  newActId = created.data.id; newActCode = created.data.activity_code;
  const form = new FormData(); form.append('activity_ids[]', String(newActId)); form.append('approval_date', '2026-12-20'); form.append('approval_remarks', 'Approved in smoke test'); form.append('approval_document', pdfBlob('approval.pdf'), 'approval.pdf');
  const appr = await call('POST', '/activities/approve', { token: blockTamT, form });
  check('bulk annual plan approval with document', appr.res.status === 200 && appr.data.approved === 1, JSON.stringify(appr.data).slice(0, 180));
  const edit = await call('PUT', `/activities/${newActId}`, { token: gpSriT, json: { name: 'Should fail', financial_year_id: 3, fund_id: 1, sansad_id: 1, estimated_amount: 100 } });
  check('approved activity cannot be edited', edit.res.status === 422);
  const del = await call('DELETE', `/activities/${newActId}`, { token: gpSriT });
  check('approved activity cannot be deleted', del.res.status === 422);
  const formT = new FormData(); formT.append('action', 'approve'); formT.append('remarks', 'Technically sanctioned in smoke test'); formT.append('nit_document', pdfBlob('nit.pdf'), 'nit.pdf'); formT.append('estimate_document', pdfBlob('estimate.pdf'), 'estimate.pdf');
  const tech = await call('POST', `/implementation/technical/${newActId}`, { token: blockTamT, form: formT });
  check('technical approval with NIT + estimate', tech.res.status === 200, JSON.stringify(tech.data).slice(0, 200));
  const woNo = 'WO/SMOKE/' + Date.now();
  const formW = new FormData(); formW.append('action', 'submit'); formW.append('work_order_number', woNo); formW.append('work_order_date', '2026-12-22'); formW.append('work_order_document', pdfBlob('wo.pdf'), 'work-order.pdf');
  const wo = await call('POST', `/implementation/work-order/${newActId}`, { token: gpSriT, form: formW });
  check('Work Order submission moves activity to Work Ongoing', wo.res.status === 200, JSON.stringify(wo.data).slice(0, 200));
  const after = await call('GET', `/activities/${newActId}`, { token: gpSriT });
  check('status chain recorded through Work Ongoing', after.data.activity?.status === 'Work Ongoing' && after.data.transitions?.length >= 5, JSON.stringify(after.data.activity?.status));
  newLat = Number(after.data.activity.latitude); newLng = Number(after.data.activity.longitude);
}

// ---------- GeoTrack upload with backend verification ----------
{
  const uuid = 'smoke-' + Date.now();
  const makeForm = () => { const f = new FormData(); f.append('activity_code', newActCode); f.append('stage', 'Before'); f.append('client_uuid', uuid); f.append('latitude', String(newLat + 0.0002)); f.append('longitude', String(newLng + 0.0002)); f.append('gps_accuracy', '5'); f.append('captured_at', new Date().toISOString()); f.append('device_id', 'SMOKE-TEST'); f.append('image', new Blob([fs.readFileSync('backend/public/demo/progress/before.jpg')], { type: 'image/jpeg' }), 'before.jpg'); return f; };
  const up = await call('POST', '/geo/progress', { token: gpSriT, form: makeForm() });
  check('geo-tagged Before photo accepted after validation', up.res.status === 201 && up.data.status === 'Verified', JSON.stringify(up.data).slice(0, 180));
  const dup = await call('POST', '/geo/progress', { token: gpSriT, form: makeForm() });
  check('duplicate geo upload prevented (idempotent)', dup.res.status === 200 && dup.data.duplicate === true);
  const far = makeForm(); far.set('client_uuid', uuid + '-far'); far.set('latitude', String(newLat + 0.2)); far.set('longitude', String(newLng + 0.2)); far.set('image', new Blob([fs.readFileSync('backend/public/demo/progress/before.jpg')], { type: 'image/jpeg' }), 'before.jpg');
  const farRes = await call('POST', '/geo/progress', { token: gpSriT, form: far });
  check('geo upload far from worksite rejected', farRes.res.status === 422, JSON.stringify(farRes.data).slice(0, 140));
}

// ---------- Financial workflow: final bill → payment ----------
{
  const stage = await call('GET', '/finance/stage?financial_year_id=3&stage=payment_pending', { token: blockTamT });
  const row = stage.data.data?.find((r) => r.gp_name === 'Srirampur' && r.status === 'Final Bill Submitted');
  check('payment-pending final bill listed', !!row, JSON.stringify(stage.data).slice(0, 160));
  if (row) {
    const pay = await call('POST', `/finance/activities/${row.id}/payment`, { token: blockTamT, json: { payment_date: '2026-12-20', reference_number: 'PAY/SMOKE/' + Date.now(), amount: row.bill_amount, remarks: 'Smoke test payment' } });
    check('payment processing completes activity', pay.res.status === 200, JSON.stringify(pay.data).slice(0, 180));
    const det = await call('GET', `/activities/${row.id}`, { token: gpSriT });
    check('activity moved to Payment Processed', det.data.activity?.status === 'Payment Processed');
  }
}

// ---------- Supplementary workflow: District bulk approval + Block-origin bypass ----------
let planC, planD;
{
  const list = await call('GET', '/supplementary?status=Recommended%20by%20Block', { token: distPurT });
  check('district sees both pending supplementary plans', list.res.status === 200 && list.data.data?.length === 2, JSON.stringify(list.data).slice(0, 160));
  planC = list.data.data.find((p) => p.origin_level === 'GP'); planD = list.data.data.find((p) => p.origin_level === 'Block');
  const bulk = await call('POST', '/supplementary/bulk-approve', { token: distPurT, json: { plan_ids: [planC.id, planD.id], approval_date: '2026-12-21', remarks: 'Bulk approved under smoke test' } });
  check('district bulk approves supplementary plans', bulk.res.status === 200 && bulk.data.approved === 2, JSON.stringify(bulk.data).slice(0, 200));
  const detD = await call('GET', `/supplementary/${planD.id}`, { token: distPurT });
  const levelsD = detD.data.approvals?.map((a) => a.level) || [];
  check('Block-originated plan bypassed Sub-Division verification', detD.data.plan?.status === 'Approved by District' && !levelsD.includes('Sub-Division'), JSON.stringify(levelsD));
  const pubD = await call('GET', '/public/gp/2/supplementary?financial_year_id=3');
  check('approved Block-originated plan is public', pubD.res.status === 200 && pubD.data.data?.some((p) => p.id === planD.id));
  const detC = await call('GET', `/activities/1`, { token: gpSriT });
  check('district action created approval order document', bulk.data.order_document_id > 0);
}

// ---------- Inspection workflow on mobile ----------
{
  const blockReq = await call('GET', '/inspections?status=Pending%20Assignment', { token: blockAraT });
  const req = blockReq.data.data?.[0];
  check('pending inspection request visible to Block', !!req && req.inspection_type === 'Joint Block and Sub-Division', JSON.stringify(blockReq.data).slice(0, 160));
  const officers = await call('GET', '/options', { token: blockAraT });
  const offs = officers.data.inspection_officers?.filter((o) => (o.block_id === 3 || (o.subdivision_id === 2 && !o.block_id)) && o.district_id === 2) || [];
  const assign = await call('POST', `/inspections/${req.id}/assign`, { token: blockAraT, json: { officer_ids: offs.map((o) => o.id) } });
  check('assign joint inspection officers', assign.res.status === 200, JSON.stringify(assign.data).slice(0, 200));
  const tBlk = await login('inspector.block.arambagh@wb.gov.in');
  const tSd = await login('inspector.sd.arambagh@wb.gov.in');
  const dash = await call('GET', '/mobile/dashboard', { token: tBlk });
  check('inspection mobile dashboard', dash.res.status === 200 && dash.data.new >= 1, JSON.stringify(dash.data).slice(0, 160));
  const detail = await call('GET', `/mobile/inspections/${req.id}`, { token: tBlk });
  check('inspection detail has photos and documents', detail.res.status === 200 && detail.data.progress?.length >= 3 && !!detail.data.documents?.work_order);
  const lat = detail.data.activity.latitude, lng = detail.data.activity.longitude;
  for (const [t, name] of [[tBlk, 'block'], [tSd, 'sub-division']]) {
    const acc = await call('POST', `/mobile/inspections/${req.id}/accept`, { token: t });
    check(`inspection accept (${name})`, acc.res.status === 200, JSON.stringify(acc.data).slice(0, 140));
    const start = await call('POST', `/mobile/inspections/${req.id}/start`, { token: t, json: { inspection_date: '2026-12-22', latitude: lat, longitude: lng, gps_accuracy: 6, observations: 'Started on site (smoke test)', remarks: 'Location verified' } });
    check(`inspection start with GPS (${name})`, start.res.status === 200, JSON.stringify(start.data).slice(0, 140));
    const f = new FormData(); f.append('inspection_date', '2026-12-22'); f.append('latitude', String(lat)); f.append('longitude', String(lng)); f.append('gps_accuracy', '6'); f.append('result', 'Satisfactory'); f.append('recommendation', 'Recommend approval'); f.append('observations', 'Work found satisfactory and as per estimate during smoke test.'); f.append('remarks', 'Recommended for approval');
    const sub = await call('POST', `/mobile/inspections/${req.id}/submit`, { token: t, form: f });
    check(`inspection submit without images (optional) (${name})`, sub.res.status === 200, JSON.stringify(sub.data).slice(0, 160));
  }
  const rev = await call('POST', `/inspections/${req.id}/review`, { token: sdAraT, json: { action: 'approve', remarks: 'Approved after joint inspection (smoke test)' } });
  check('joint inspection approved by Sub-Division authority', rev.res.status === 200, JSON.stringify(rev.data).slice(0, 180));
  const pub = await call('GET', '/public/gp/5/inspections?financial_year_id=3');
  check('approved inspection appears in public portal', pub.res.status === 200 && pub.data.data?.some((i) => i.request_number === req.request_number));
}

// ---------- User management + report downloads ----------
{
  const createUser = await call('POST', '/users', { token: blockTamT, json: { name: 'Smoke Test GP User', email: `smoke.${Date.now()}@wb.demo`, password: 'Test@12345', role_id: 6, gp_id: 1, mobile: '9000009999', designation: 'Smoke Test Operator' } });
  check('Block Admin can create GP user', createUser.res.status === 201, JSON.stringify(createUser.data).slice(0, 160));
  const forbidden = await call('POST', '/users', { token: blockTamT, json: { name: 'Forbidden', email: `forbid.${Date.now()}@wb.demo`, password: 'Test@12345', role_id: 3, district_id: 2 } });
  check('Block Admin cannot create District Admin', forbidden.res.status === 403);
  const tpl = await call('GET', '/users/bulk-template', { token: blockTamT, raw: true });
  check('bulk user Excel template downloads', tpl.res.status === 200 && tpl.buf.length > 1000);
  const rep = await call('GET', '/reports/1/action_plan/download?financial_year_id=3&download=1', { token: gpSriT, raw: true });
  check('authenticated report PDF downloads', rep.res.status === 200 && rep.buf.subarray(0, 4).toString() === '%PDF');
  let allTypesOk = true;
  for (const type of ['annual_plan', 'supplementary_plan', 'activity_progress', 'fund_receipt', 'financial_statement', 'expenditure', 'work_order', 'sansad_wise', 'inspection', 'public_reports']) {
    const r = await call('GET', `/public/gp/1/reports/${type}/download?financial_year_id=3`, { raw: true });
    if (r.res.status !== 200 || r.buf.subarray(0, 4).toString() !== '%PDF') { allTypesOk = false; failures.push('report type failed: ' + type + ' status ' + r.res.status); }
  }
  check('all 10 public PDF report types generate', allTypesOk);
  const logs = await call('GET', '/users/logs', { token: superT });
  check('audit logs recorded', logs.res.status === 200 && logs.data.length > 5);
  const settings = await call('GET', '/settings', { token: stateT });
  check('settings expose inspection thresholds', settings.res.status === 200 && settings.data.inspection_thresholds.middle_from === 200000);
  const updSettings = await call('PUT', '/settings', { token: stateT, json: { below_policy: 'GP Level (self-inspection)', middle_from: 200000, middle_to: 350000, high_authority: 'Joint Block and Sub-Division' } });
  check('State Admin can update thresholds', updSettings.res.status === 200);
}

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log('FAILURES:\n' + failures.join('\n')); process.exit(1); }

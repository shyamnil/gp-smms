import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, fetchFile, money, shortMoney, fmtDate, fmtDateTime, todayISO } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { canAssignInspection, canReviewInspection, isInspector } from '../lib/roles';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Tabs, Textarea, KeyValue } from '../components/ui';
import { ShieldCheck, Plus, RefreshCw, Eye, Search, MapPin, Clock, Users, CheckCircle2, XCircle, RotateCcw, FileText, Paperclip, Download, AlertTriangle, Image as ImageIcon } from 'lucide-react';

const TYPES = ['GP Level (self-inspection)', 'Sub-Division', 'Joint Block and Sub-Division'];
const STATUSES = ['Pending Assignment', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Returned', 'Approved', 'Rejected'];
const RANK: Record<string, number> = { super_admin: 1, state_admin: 2, district_admin: 3, subdivision_admin: 4, block_admin: 5 };

export default function InspectionsPage() {
  const { user } = useAuth(); const toast = useToast();
  const role = user?.role || '';
  const inspector = isInspector(role);
  const assigner = canAssignInspection(role);
  const [searchParams, setSearchParams] = useSearchParams();
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ financial_year_id: '', status: '', inspection_type: '', q: '' });
  const [tab, setTab] = useState('requests');
  const [rows, setRows] = useState<any[]>([]);
  const [ready, setReady] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState<any>(null);
  const [dLoading, setDLoading] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [selectedOfficers, setSelectedOfficers] = useState<number[]>([]);
  const [reviewAction, setReviewAction] = useState<'approve' | 'return' | 'reject'>('approve');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [busy, setBusy] = useState(false);

  const [genRow, setGenRow] = useState<any>(null);
  const [genForm, setGenForm] = useState({ priority: 'Normal', due_date: '' });

  useEffect(() => {
    api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), status: '', inspection_type: '', q: '' }); }).catch((e) => setError(e.message));
  }, []);

  const load = async (f = filters) => {
    setLoading(true); setError('');
    try {
      const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.status) q.set('status', f.status); if (f.inspection_type) q.set('inspection_type', f.inspection_type); if (f.q) q.set('q', f.q);
      const d = await api.get(`/inspections?${q.toString()}`); setRows(d.data || []);
      if (!inspector) { const r = await api.get(`/inspections/ready${f.q ? `?q=${encodeURIComponent(f.q)}` : ''}`); setReady(r.data || []); }
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters]);

  const openDetail = async (id: number) => {
    setDetailId(id); setDLoading(true); setDetail(null); setReviewAction('approve'); setReviewRemarks('');
    try { const d = await api.get(`/inspections/${id}`); setDetail(d); setSelectedOfficers((d.request.assignments || []).map((a: any) => a.officer_id)); }
    catch (e: any) { toast.error(e.message); setDetailId(null); } finally { setDLoading(false); }
  };
  useEffect(() => { const id = Number(searchParams.get('id') || 0); if (id > 0) openDetail(id); }, []);

  const refreshDetail = async () => { if (detailId) { try { const d = await api.get(`/inspections/${detailId}`); setDetail(d); setSelectedOfficers((d.request.assignments || []).map((a: any) => a.officer_id)); } catch { /* ignore */ } } };

  const generate = async () => {
    if (!genRow) return;
    setBusy(true);
    try { const d = await api.post('/inspections/generate', { activity_id: genRow.id, priority: genForm.priority, due_date: genForm.due_date || null }); toast.success(d.message); setGenRow(null); setTab('requests'); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const assign = async () => {
    if (selectedOfficers.length === 0) { toast.error('Select at least one inspection officer.'); return; }
    setBusy(true);
    try { const d = await api.post(`/inspections/${detailId}/assign`, { officer_ids: selectedOfficers }); toast.success(d.message); await refreshDetail(); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const review = async () => {
    if ((reviewAction === 'return' || reviewAction === 'reject') && !reviewRemarks.trim()) { toast.error('Remarks are required to return or reject an inspection.'); return; }
    const label = reviewAction === 'approve' ? 'Approve this inspection?' : reviewAction === 'return' ? 'Return this inspection report to the officer for correction?' : 'Reject this inspection? The activity will return to Work Completed for a fresh inspection.';
    if (!confirm(label)) return;
    setBusy(true);
    try { const d = await api.post(`/inspections/${detailId}/review`, { action: reviewAction, remarks: reviewRemarks || null }); toast.success(d.message); setReviewRemarks(''); await refreshDetail(); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const jobPriority = (est: number) => {
    const t = options?.defaults || {};
    if (est < Number(t.middle_from || 200000)) return t.below_threshold || 'GP Level (self-inspection)';
    if (est <= Number(t.middle_to || 350000)) return t.middle_authority || 'Sub-Division';
    return t.high_authority || 'Joint Block and Sub-Division';
  };

  const eligibleOfficers = useMemo(() => {
    if (!detail?.gp || !options) return [];
    const gp = detail.gp;
    return (options.inspection_officers || []).filter((o: any) => {
      if (o.gp_id) return Number(o.gp_id) === Number(gp.id);
      if (o.block_id) return Number(o.block_id) === Number(gp.block_id);
      if (o.subdivision_id) return Number(o.subdivision_id) === Number(gp.subdivision_id);
      return Number(o.district_id) === Number(gp.district_id);
    });
  }, [detail, options]);

  const canAssignNow = !!detail && assigner && ['Pending Assignment', 'Pending', 'Returned'].includes(detail.request.status);
  const canReviewNow = !!detail && canReviewInspection(role) && ['Completed', 'Returned'].includes(detail.request.status) && (detail.request.inspection_type === 'GP Level (self-inspection)' ? (RANK[role] || 99) <= 5 : ['subdivision_admin', 'district_admin', 'state_admin', 'super_admin'].includes(role));
  const docDownload = async (doc: any, fallback = 'document.pdf') => { try { await fetchFile(`/documents/${doc.id}/download`, { fallbackName: doc.original_name || doc.title || fallback }); } catch (e: any) { toast.error(e.message); } };

  return (
    <div>
      <PageHeader title={inspector ? 'Assigned Inspections' : 'Inspections'} subtitle={inspector ? 'Inspection requests assigned to you. Accept, inspect and submit reports in the GP-SMMS Inspection Android app.' : 'Inspection requests are generated from Work Completed activities with verified Completed photographs. Request type follows the amount thresholds set by the State Admin.'} icon={<ShieldCheck className="w-5 h-5" />} actions={<Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button>} />
      {inspector && <Alert kind="info" className="mb-4">Your field inspection actions are performed in the <strong>GP-SMMS Inspection</strong> Android app: accept the request, start with GPS, fill observations and submit. This page shows the same assigned requests and submitted reports.</Alert>}
      <Card className="p-4 mb-4"><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
        <Field label="Inspection type"><Select value={filters.inspection_type} onChange={(e) => setFilters({ ...filters, inspection_type: e.target.value })}><option value="">All types</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Status"><Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field label="Search"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><Input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') load(); }} placeholder="Request no., activity code or name" className="pl-9" /></div></Field>
      </div></Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        {!inspector && <div className="px-2 pt-1"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'requests', label: 'Inspection requests', count: rows.length }, { key: 'ready', label: 'Ready for inspection', count: ready.length }]} /></div>}
        {loading ? <Spinner /> : tab === 'ready' && !inspector ? (
          <>
            <div className="px-4 py-3 border-b border-orange-100 bg-orange-100/60/60 text-xs text-slate-600">These activities are physically complete with a verified Completed stage photograph and have no open inspection request. Click “Generate request” to compute the required inspection type from the current State Admin thresholds.</div>
            {ready.length === 0 ? <EmptyState title="No activities are ready for inspection" text="An activity becomes ready when its status is Work Completed and a verified Completed-stage photograph has been published or verified." /> : (
              <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
                <thead><tr><th>Activity</th><th>GP / Block</th><th className="text-right">Estimated amount</th><th>Inspection type by threshold</th><th className="text-right">Action</th></tr></thead>
                <tbody>{ready.map((r: any) => (
                  <tr key={r.id}><td><div className="font-semibold text-[13px] text-slate-900">{r.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code} · {r.fy_name}</div></td><td className="text-[12px]">{r.gp_name} GP<div className="text-[11px] text-slate-500">{r.block_name} Block</div></td><td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td><td className="text-[12px]">{jobPriority(Number(r.estimated_amount))}</td><td className="text-right"><Button size="sm" onClick={() => { setGenRow(r); setGenForm({ priority: 'Normal', due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) }); }}><Plus className="w-3.5 h-3.5" /> Generate request</Button></td></tr>
                ))}</tbody>
              </table></div>
            )}
          </>
        ) : rows.length === 0 ? <EmptyState title={inspector ? 'No inspections are assigned to you' : 'No inspection requests found'} text={inspector ? 'When an administrator assigns an inspection request to you, it appears here.' : 'Generate a request from the Ready for inspection tab, or change the filters.'} /> : (
          <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr><th>Request No.</th><th>Activity</th><th>GP / Block</th><th className="text-right">Estimate</th><th>Inspection type</th><th>Due date</th><th>Status</th><th>Assigned officer(s)</th><th className="sticky right-0 bg-orange-100/60 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.18)]">Action</th></tr></thead>
            <tbody>{rows.map((r: any) => (
              <tr key={r.id}>
                <td><div className="font-mono text-[11px] text-gov-800 font-semibold">{r.request_number}</div><div className="text-[10.5px] text-slate-500 mt-0.5">{fmtDate(r.created_at)}</div></td>
                <td className="max-w-[250px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.activity_name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div></td>
                <td className="text-[12px]">{r.gp_name} GP<div className="text-[11px] text-slate-500">{r.block_name} Block</div></td>
                <td className="text-right text-[13px] font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td>
                <td className="text-[12px] max-w-[170px]">{r.inspection_type}</td>
                <td className="text-[12px] whitespace-nowrap">{fmtDate(r.due_date)}{r.priority && r.priority !== 'Normal' && <div className="text-[10.5px] font-semibold text-saffron-700">{r.priority} priority</div>}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="text-[11.5px]">{(r.assignments || []).length === 0 ? <span className="text-slate-400">Not assigned</span> : (r.assignments || []).map((a: any) => <div key={a.id} className="leading-snug">{a.officer_name}<span className="text-slate-400"> · {a.status}</span></div>)}</td>
                <td className="sticky right-0 bg-orange-100 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.18)]"><Button size="xs" variant="outline" onClick={() => openDetail(r.id)}><Eye className="w-3.5 h-3.5" /> Open</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>

      {/* Generate request modal */}
      <Modal open={!!genRow} onClose={() => setGenRow(null)} title="Generate inspection request" subtitle={genRow ? `${genRow.activity_code} – ${genRow.name}` : ''} size="md"
        footer={<><Button variant="outline" onClick={() => setGenRow(null)}>Cancel</Button><Button loading={busy} onClick={generate}><ShieldCheck className="w-4 h-4" /> Generate request</Button></>}>
        {genRow && <div className="space-y-4">
          <div className="rounded-xl border border-orange-200 p-4 grid sm:grid-cols-2 gap-4"><KeyValue label="Gram Panchayat">{genRow.gp_name} GP ({genRow.block_name} Block)</KeyValue><KeyValue label="Estimated amount"><span className="font-bold text-gov-900">{money(genRow.estimated_amount)}</span></KeyValue><KeyValue label="Inspection type by current threshold" className="sm:col-span-2"><StatusBadge status={jobPriority(Number(genRow.estimated_amount))} /></KeyValue></div>
          <Alert kind="info">The type is computed by the backend from the State Admin thresholds. If the configured policy is “No inspection”, the activity moves directly to Inspection Completed. Otherwise a request is created as Pending Assignment and must be assigned to inspection officer(s) by a manager.</Alert>
          <div className="grid sm:grid-cols-2 gap-3"><Field label="Priority"><Select value={genForm.priority} onChange={(e) => setGenForm({ ...genForm, priority: e.target.value })}><option>Normal</option><option>High</option><option>Urgent</option></Select></Field><Field label="Due date" hint="Optional. Must be today or later."><Input type="date" min={todayISO()} value={genForm.due_date} onChange={(e) => setGenForm({ ...genForm, due_date: e.target.value })} /></Field></div>
        </div>}
      </Modal>

      {/* Detail modal */}
      {detailId && (
        <Modal open={!!detailId} onClose={() => { setDetailId(null); setDetail(null); setSearchParams({}); }} title={detail ? `Inspection ${detail.request.request_number}` : 'Inspection request'} subtitle={detail ? `${detail.activity.name}` : ''} size="2xl"
          footer={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setDetailId(null); setDetail(null); setSearchParams({}); }}>Close</Button></div>}>
          {dLoading || !detail ? <Spinner /> : (() => {
            const req = detail.request; const gp = detail.gp; const act = detail.activity;
            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2"><StatusBadge status={req.status} /><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gov-50 text-gov-800 border border-gov-200">{req.inspection_type}</span><span className="text-[11px] text-slate-500">Priority: <strong>{req.priority || 'Normal'}</strong></span><span className="text-[11px] text-slate-500">Due: <strong>{fmtDate(req.due_date)}</strong></span><span className="text-[11px] text-slate-500">Created: {fmtDate(req.created_at)}</span></div>
                {req.status === 'Pending Assignment' && <Alert kind="warn">This request is waiting for officer assignment. {assigner ? 'Select eligible officer(s) below and assign.' : 'A Block, Sub-Division, District or State administrator can assign officers.'}</Alert>}
                {req.status === 'Pending' && <Alert kind="info">Assigned. Officer(s) must accept the request in the GP-SMMS Inspection app.</Alert>}
                {['Accepted', 'In Progress'].includes(req.status) && <Alert kind="info">Inspection is in progress in the mobile app. The report will appear here after submission.</Alert>}
                {req.status === 'Completed' && <Alert kind="warn">The inspection report is submitted and awaits review by the competent authority.</Alert>}
                {req.status === 'Returned' && <Alert kind="warn">The report was returned for correction. The officer can correct and resubmit it in the mobile app, or a manager can reassign officers.</Alert>}
                {req.status === 'Approved' && <Alert kind="success">Inspection approved. The activity moved to Inspection Completed and the GP can submit the final bill.</Alert>}
                {req.status === 'Rejected' && <Alert kind="error">Inspection rejected. The activity returned to Work Completed for a fresh inspection request.</Alert>}

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 rounded-xl border border-orange-200 p-4">
                  <KeyValue label="Activity"><span className="font-semibold">{act.name}</span><div className="text-[11px] font-mono text-gov-800 mt-0.5">{act.activity_code}</div></KeyValue>
                  <KeyValue label="Gram Panchayat">{gp.name} GP<div className="text-[11px] text-slate-500">{gp.block_name} Block · {gp.subdivision_name} Sub-Division · {gp.district_name}</div></KeyValue>
                  <KeyValue label="Estimated amount"><span className="font-bold text-gov-900">{money(act.estimated_amount)}</span></KeyValue>
                  <KeyValue label="Fund / Sansad">{act.fund_name}{act.sansad_number ? ` · Sansad ${act.sansad_number}` : ''}</KeyValue>
                  <KeyValue label="Work Order">{detail.work_order ? `${detail.work_order.work_order_number} · ${money(detail.work_order.amount)} · ${fmtDate(detail.work_order.work_order_date)}` : 'Not available'}</KeyValue>
                  <KeyValue label="Worksite coordinates">{act.latitude && act.longitude ? `${Number(act.latitude).toFixed(6)}, ${Number(act.longitude).toFixed(6)}` : 'Not recorded'}<div className="text-[11px] text-slate-500">{act.location || ''}</div></KeyValue>
                </div>

                <div className="grid lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-orange-200 p-4">
                    <h4 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-1.5"><FileText className="w-4 h-4 text-gov-700" /> Documents</h4>
                    <div className="space-y-1.5 text-[12px]">{Object.entries(detail.documents || {}).map(([k, d]: any) => <div key={k} className="flex items-center justify-between gap-2"><span className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</span>{d ? <button onClick={() => docDownload(d)} className="inline-flex items-center gap-1 font-semibold text-gov-800 hover:underline"><Paperclip className="w-3.5 h-3.5" />{d.original_name || d.title || 'Download'}</button> : <span className="text-slate-400">Not available</span>}</div>)}</div>
                  </div>
                  <div className="rounded-xl border border-orange-200 p-4">
                    <h4 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-1.5"><Users className="w-4 h-4 text-gov-700" /> Assigned officers</h4>
                    {(req.assignments || []).length === 0 ? <div className="text-xs text-slate-500">No officers assigned yet.</div> : <div className="space-y-2">{req.assignments.map((a: any) => <div key={a.id} className="text-[12px] flex items-start justify-between gap-2"><div><div className="font-semibold text-slate-800">{a.officer_name} <span className="text-[10.5px] font-semibold text-slate-500">({a.role_in_inspection})</span></div><div className="text-[11px] text-slate-500">{a.officer_designation}</div>{a.accepted_at && <div className="text-[10.5px] text-slate-400">Accepted {fmtDateTime(a.accepted_at)}</div>}</div><StatusBadge status={a.status} /></div>)}</div>}
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-900 text-sm mb-2">Geo-tagged progress photographs ({detail.progress?.length || 0} records)</h4>
                  <div className="grid md:grid-cols-3 gap-3">{(detail.progress || []).map((p: any) => (
                    <div key={p.id} className="rounded-xl border border-orange-200 p-3"><div className="flex items-center justify-between mb-2"><span className="text-[12px] font-bold text-slate-800">{p.stage}</span><span className="text-[10.5px] text-slate-500">{fmtDate(p.captured_at)}</span></div>{(p.images || []).length > 0 ? <div className="grid grid-cols-2 gap-1.5">{(p.images || []).map((img: any) => <a key={img.id} href={`/${img.file_path}`} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-orange-200"><img src={`/${img.file_path}`} alt={`${act.name} ${p.stage}`} loading="lazy" className="w-full h-24 object-cover" /></a>)}</div> : <div className="h-24 rounded-lg bg-orange-100/60 border border-dashed border-orange-200 flex items-center justify-center text-slate-400 text-xs gap-1"><ImageIcon className="w-4 h-4" />No image</div>}<div className="text-[10.5px] text-slate-500 mt-2"><MapPin className="w-3 h-3 inline mr-0.5" />{p.verified_latitude ? `${Number(p.verified_latitude).toFixed(5)}, ${Number(p.verified_longitude).toFixed(5)}` : 'No GPS'} · ±{Number(p.gps_accuracy || 0).toFixed(0)} m</div></div>
                  ))}</div>
                </div>

                {(req.inspections || []).length > 0 && <div>
                  <h4 className="font-bold text-slate-900 text-sm mb-2">Inspection reports ({req.inspections.length})</h4>
                  <div className="space-y-3">{req.inspections.map((i: any) => (
                    <div key={i.id} className="rounded-xl border border-orange-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2"><div className="text-[12.5px] font-bold text-slate-800">{i.inspector_name || 'Inspection officer'} <span className="font-normal text-slate-500">· inspected {fmtDate(i.inspection_date)}</span></div><div className="flex items-center gap-2"><StatusBadge status={i.status} /><span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gov-50 text-gov-800 border border-gov-200"><CheckCircle2 className="w-3 h-3" />{i.result}</span></div></div>
                      <div className="grid md:grid-cols-2 gap-3 text-[12px]"><div className="bg-orange-100/60 rounded-lg p-3"><div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Observations</div><div className="text-slate-700 mt-1 leading-relaxed">{i.observations || '—'}</div></div><div className="bg-orange-100/60 rounded-lg p-3"><div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Recommendation & remarks</div><div className="text-slate-700 mt-1 leading-relaxed">{i.recommendation || '—'}{i.remarks ? <span className="block text-slate-500 mt-0.5">{i.remarks}</span> : null}</div></div></div>
                      {(i.remarks_list || []).length > 0 && <div className="mt-2 text-[11.5px] text-slate-600"><span className="font-semibold text-slate-700">Progress notes: </span>{i.remarks_list.map((n: any) => <span key={n.id} className="block">• {n.remark} <span className="text-slate-400">({n.created_by_name || 'Officer'}, {fmtDateTime(n.created_at)})</span></span>)}</div>}
                      {(i.documents || []).length > 0 && <div className="mt-2 flex flex-wrap gap-2">{i.documents.map((d: any) => <button key={d.id} onClick={() => docDownload(d)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-gov-800 bg-gov-50 border border-gov-200 rounded-lg px-2 py-1 hover:bg-gov-100"><Paperclip className="w-3 h-3" />{d.caption || d.original_name || 'Evidence'}</button>)}</div>}
                      {i.review_remarks && <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] text-amber-900"><strong>Review remarks:</strong> {i.review_remarks}</div>}
                    </div>
                  ))}</div>
                </div>}

                {canAssignNow && (
                  <div className="rounded-xl border border-gov-200 bg-gov-50/50 p-4">
                    <h4 className="font-bold text-gov-950 text-sm">Assign inspection officer(s)</h4>
                    <p className="text-[11.5px] text-slate-600 mt-1">{req.inspection_type === 'Joint Block and Sub-Division' ? 'Joint inspection needs at least two officers: one with Block jurisdiction and one with Sub-Division jurisdiction over this Gram Panchayat.' : 'Select one or more eligible active inspection officers with jurisdiction over this Gram Panchayat.'}</p>
                    {eligibleOfficers.length === 0 ? <Alert kind="warn" className="mt-3">No active inspection officer has jurisdiction over this Gram Panchayat. Create an Inspection User for the Block or Sub-Division first.</Alert> : (
                      <div className="grid md:grid-cols-2 gap-2 mt-3">{eligibleOfficers.map((o: any) => {
                        const checked = selectedOfficers.includes(o.id); const level = o.gp_id ? 'GP level' : o.block_id ? 'Block jurisdiction' : o.subdivision_id ? 'Sub-Division jurisdiction' : 'District jurisdiction';
                        return <label key={o.id} className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition ${checked ? 'border-gov-500 bg-orange-100 ring-1 ring-gov-500/20' : 'border-orange-200 bg-orange-100 hover:border-orange-300'}`}><input type="checkbox" checked={checked} onChange={(e) => setSelectedOfficers(e.target.checked ? [...selectedOfficers, o.id] : selectedOfficers.filter((x) => x !== o.id))} className="mt-0.5 w-4 h-4 accent-gov-700" /><div className="min-w-0"><div className="text-[12.5px] font-semibold text-slate-800">{o.name}</div><div className="text-[11px] text-slate-500">{o.designation}</div><div className="text-[10.5px] text-gov-700 font-semibold mt-0.5">{level}</div></div></label>;
                      })}</div>
                    )}
                    <div className="mt-3 flex justify-end"><Button loading={busy} onClick={assign} disabled={eligibleOfficers.length === 0}><Users className="w-4 h-4" /> Assign selected ({selectedOfficers.length})</Button></div>
                  </div>
                )}

                {canReviewNow && (
                  <div className="rounded-xl border border-gov-200 bg-gov-50/50 p-4">
                    <h4 className="font-bold text-gov-950 text-sm">Review submitted inspection report</h4>
                    <p className="text-[11.5px] text-slate-600 mt-1">Approve to move the activity to Inspection Completed. Return sends the report back to the officer for correction. Reject cancels the inspection and returns the activity to Work Completed for a fresh request.</p>
                    <div className="mt-3 space-y-2.5">
                      <Field label="Action"><Select value={reviewAction} onChange={(e) => setReviewAction(e.target.value as any)}><option value="approve">Approve inspection</option><option value="return">Return report for correction</option><option value="reject">Reject inspection</option></Select></Field>
                      <Field label={reviewAction === 'approve' ? 'Remarks (optional)' : 'Remarks (required)'}><Textarea rows={2} value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} placeholder={reviewAction === 'approve' ? 'Optional approval remarks' : 'Explain what needs correction or why the inspection is rejected'} /></Field>
                      <div className="flex justify-end"><Button loading={busy} onClick={review} variant={reviewAction === 'approve' ? 'primary' : reviewAction === 'reject' ? 'danger' : 'saffron'}>{reviewAction === 'approve' ? <><CheckCircle2 className="w-4 h-4" /> Approve inspection</> : reviewAction === 'return' ? <><RotateCcw className="w-4 h-4" /> Return report</> : <><XCircle className="w-4 h-4" /> Reject inspection</>}</Button></div>
                    </div>
                  </div>
                )}
                {inspector && <Alert kind="info">Use the <strong>GP-SMMS Inspection</strong> Android app for field actions (accept, start with GPS, submit report). This page is read-only for inspection officers.</Alert>}
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
}

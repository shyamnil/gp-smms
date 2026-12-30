import { useEffect, useState } from 'react';
import { api, money, shortMoney, fmtDate, fmtDateTime } from '../lib/api';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea } from '../components/ui';
import { Camera, RefreshCw, CheckCircle2, XCircle, Eye, EyeOff, MapPin, Clock, Image as ImageIcon, Ban, Info } from 'lucide-react';

const STAGES = ['Before', 'Ongoing', 'Completed'];

export default function ProgressPage() {
  const toast = useToast();
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ financial_year_id: '', gp_id: '' });
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [action, setAction] = useState<{ progress: any; row: any; kind: 'verify' | 'reject' | 'publish' | 'unpublish'; remarks: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), gp_id: '' }); }).catch((e) => setError(e.message)); }, []);
  const load = async (f = filters) => {
    setLoading(true); setError('');
    try { const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.gp_id) q.set('gp_id', f.gp_id); const d = await api.get(`/implementation/progress?${q.toString()}`); setRows(d.data || []); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters]);

  const doAction = async () => {
    if (!action) return;
    if ((action.kind === 'reject' || action.kind === 'unpublish') && action.remarks.trim().length < 3) { toast.error('Add a short remark for this action.'); return; }
    setBusy(true);
    try { const d = await api.post(`/implementation/progress/${action.progress.id}/review`, { action: action.kind, remarks: action.remarks || null }); toast.success(d.message); setAction(null); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const summary = { total: rows.length, withPhotos: rows.filter((r) => (r.progress || []).length > 0).length, pending: rows.filter((r) => !(r.progress || []).some((p: any) => p.stage === 'Completed' && p.is_verified && p.status !== 'Rejected')).length };

  return (
    <div>
      <PageHeader title="Physical Progress" subtitle="Geo-tagged photographs in three stages: Before, Ongoing and Completed. The backend verifies GPS location, accuracy, capture time, stage order and image validity at upload. Publishing a verified record makes it visible on the Citizen Portal." icon={<Camera className="w-5 h-5" />} actions={<Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button>} />
      <Card className="p-4 mb-4"><div className="grid sm:grid-cols-3 gap-3">
        <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
        <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })}><option value="">All GPs in my jurisdiction</option>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
        <div className="grid grid-cols-3 gap-2 items-end"><div className="rounded-lg bg-gov-50 border border-gov-100 px-2.5 py-2"><div className="text-[10px] font-semibold uppercase text-gov-700">Works</div><div className="text-base font-bold text-gov-900">{summary.total}</div></div><div className="rounded-lg bg-sky-50 border border-sky-100 px-2.5 py-2"><div className="text-[10px] font-semibold uppercase text-sky-700">With photos</div><div className="text-base font-bold text-sky-900">{summary.withPhotos}</div></div><div className="rounded-lg bg-amber-50 border border-amber-100 px-2.5 py-2"><div className="text-[10px] font-semibold uppercase text-amber-700">Pending stage 3</div><div className="text-base font-bold text-amber-900">{summary.pending}</div></div></div>
      </div></Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Alert kind="info" className="mb-4">Field staff capture photographs in the <strong>GP-SMMS GeoTrack</strong> Android app. Uploads that pass backend validation are marked <strong>Verified</strong> automatically. A human officer then decides whether a verified photograph is <strong>Published</strong> for citizens, or <strong>Rejected</strong> with remarks. Only published photographs are visible on the public portal.</Alert>
      {loading ? <Spinner /> : rows.length === 0 ? <EmptyState title="No works with issued Work Orders found" text="Issue a Work Order from the Work Order page, or change the filters." /> : (
        <div className="space-y-4">{rows.map((r: any) => (
          <Card key={r.id} className="overflow-hidden">
            <div className="px-4 py-3 bg-orange-100/60 border-b border-orange-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
              <div><div className="font-semibold text-slate-900 text-sm">{r.name}</div><div className="text-[11px] text-slate-500 mt-0.5"><span className="font-mono text-gov-800">{r.activity_code}</span> · {r.gp_name} GP · WO {r.work_order_number} · {money(r.estimated_amount)} · {r.fy_name}</div></div>
              <div className="flex items-center gap-2"><StatusBadge status={r.status} /><span className="text-[11px] text-slate-500">{r.location || 'No location text'}{r.latitude && r.longitude ? ` · ${Number(r.latitude).toFixed(4)}, ${Number(r.longitude).toFixed(4)}` : ' · No worksite coordinates'}</span></div>
            </div>
            <div className="grid lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-orange-100">
              {STAGES.map((stage) => {
                const records = (r.progress || []).filter((p: any) => p.stage === stage);
                return (
                  <div key={stage} className="p-4">
                    <div className="flex items-center justify-between mb-2"><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{stage === 'Before' ? '1 · Before beginning' : stage === 'Ongoing' ? '2 · Work ongoing' : '3 · Work completed'}</div><span className="text-[10.5px] text-slate-400">{records.length} record(s)</span></div>
                    {records.length === 0 ? <div className="rounded-lg border border-dashed border-orange-200 bg-orange-100/60 h-32 flex flex-col items-center justify-center text-slate-400 text-xs gap-1"><ImageIcon className="w-5 h-5" />No photograph uploaded<button onClick={() => setAction({ progress: { id: 0 }, row: r, kind: 'verify', remarks: '' })} className="hidden" /></div> : records.map((p: any) => (
                      <div key={p.id} className={`rounded-xl border p-3 mb-2 last:mb-0 ${p.status === 'Rejected' ? 'border-red-200 bg-red-50/40' : p.is_verified ? 'border-orange-300 bg-orange-100/30' : 'border-amber-200 bg-amber-50/30'}`}>
                        <div className="flex flex-wrap items-center gap-1.5 mb-2"><StatusBadge status={p.status} /><span className={`text-[10.5px] font-semibold ${p.is_verified ? 'text-orange-700' : 'text-amber-700'}`}>{p.is_verified ? 'GPS/timestamp verified' : 'Awaiting verification'}</span>{p.is_public ? <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-gov-800"><Eye className="w-3 h-3" /> Published publicly</span> : <span className="text-[10.5px] text-slate-400">Not public</span>}</div>
                        {(p.images || []).length > 0 && <div className="grid grid-cols-2 gap-1.5">{p.images.map((img: any) => <a key={img.id} href={`/${img.file_path}`} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-orange-200 bg-orange-100"><img src={`/${img.file_path}`} alt={`${r.name} – ${stage}`} loading="lazy" className="w-full h-24 object-cover" /></a>)}</div>}
                        <div className="text-[11px] text-slate-600 mt-2 space-y-0.5 leading-relaxed"><div className="flex items-start gap-1"><MapPin className="w-3 h-3 mt-0.5 shrink-0" />{p.verified_latitude ? `${Number(p.verified_latitude).toFixed(5)}, ${Number(p.verified_longitude).toFixed(5)}` : 'No GPS'} · ±{Number(p.gps_accuracy || 0).toFixed(0)} m{p.distance_from_site_m != null ? ` · ${Number(p.distance_from_site_m).toFixed(0)} m from site` : ''}</div><div className="flex items-start gap-1"><Clock className="w-3 h-3 mt-0.5 shrink-0" />{fmtDateTime(p.captured_at)} · by {p.uploaded_by_name || '—'}</div>{p.review_remarks && <div className="text-[11px] text-slate-500 italic">Remarks: {p.review_remarks}</div>}</div>
                        <div className="flex flex-wrap gap-1.5 mt-2.5">
                          {p.status !== 'Rejected' && !p.is_verified && <><Button size="xs" onClick={() => setAction({ progress: p, row: r, kind: 'verify', remarks: '' })}><CheckCircle2 className="w-3 h-3" /> Verify</Button><Button size="xs" variant="danger" onClick={() => setAction({ progress: p, row: r, kind: 'reject', remarks: '' })}><XCircle className="w-3 h-3" /> Reject</Button></>}
                          {p.status !== 'Rejected' && p.is_verified && (p.is_public ? <Button size="xs" variant="outline" onClick={() => setAction({ progress: p, row: r, kind: 'unpublish', remarks: '' })}><EyeOff className="w-3 h-3" /> Unpublish</Button> : <Button size="xs" variant="secondary" onClick={() => setAction({ progress: p, row: r, kind: 'publish', remarks: '' })}><Eye className="w-3 h-3" /> Publish to portal</Button>)}
                          {p.status === 'Rejected' && <span className="text-[10.5px] text-red-600 inline-flex items-center gap-1"><Ban className="w-3 h-3" /> Rejected records cannot be published; capture a fresh photo in GeoTrack.</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </Card>
        ))}</div>
      )}

      <Modal open={!!action} onClose={() => setAction(null)} title={action?.kind === 'verify' ? 'Verify progress record' : action?.kind === 'reject' ? 'Reject progress record' : action?.kind === 'publish' ? 'Publish photograph to Citizen Portal' : 'Unpublish photograph'} size="md"
        footer={<><Button variant="outline" onClick={() => setAction(null)}>Cancel</Button><Button variant={action?.kind === 'reject' || action?.kind === 'unpublish' ? 'danger' : 'primary'} loading={busy} onClick={doAction}>{action?.kind === 'verify' ? 'Confirm verification' : action?.kind === 'reject' ? 'Reject record' : action?.kind === 'publish' ? 'Publish now' : 'Unpublish'}</Button></>}>
        {action && <div className="space-y-3">
          <div className="text-[12px] text-slate-600 rounded-lg bg-orange-100/60 border border-orange-200 p-3"><div className="font-semibold text-slate-800">{action.row.name}</div><div className="font-mono text-[11px] text-gov-800 mt-0.5">{action.row.activity_code}</div>{action.progress?.stage && <div className="mt-1">Stage: <strong>{action.progress.stage}</strong> · Captured {fmtDateTime(action.progress.captured_at)}</div>}</div>
          {action.kind === 'publish' && <Alert kind="info">Publishing makes this verified photograph, its GPS location and capture time visible to the public on the Citizen Portal for {action.row.gp_name} Gram Panchayat.</Alert>}
          {action.kind === 'verify' && <Alert kind="info">Confirm that the photograph matches the worksite and stage. Verification marks GPS and timestamp as checked by a human officer.</Alert>}
          <Field label={action.kind === 'reject' || action.kind === 'unpublish' ? 'Remarks (required)' : 'Remarks (optional)'}><Textarea rows={3} value={action.remarks} onChange={(e) => setAction({ ...action, remarks: e.target.value })} placeholder={action.kind === 'reject' ? 'Why is this photograph rejected?' : 'Optional remarks for the audit record'} /></Field>
        </div>}
      </Modal>
    </div>
  );
}

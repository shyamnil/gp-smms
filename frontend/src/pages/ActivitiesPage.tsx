import { useEffect, useMemo, useState } from 'react';
import { api, fetchFile, money, shortMoney, fmtDate, fmtDateTime, todayISO } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea, KeyValue } from '../components/ui';
import { ClipboardList, Plus, Pencil, Trash2, Send, Ban, Eye, FileSpreadsheet, RefreshCw, Paperclip, Download, MapPin, History, XCircle } from 'lucide-react';

const blank = { gp_id: '', name: '', description: '', financial_year_id: '', plan_type: 'Annual', fund_id: '', sansad_id: '', scheme_category: '', estimated_amount: '', location: '', latitude: '', longitude: '', beneficiary_details: '', technical_details: '', action: 'draft' };

export default function ActivitiesPage() {
  const { user } = useAuth(); const toast = useToast();
  const isGp = user?.role === 'gp_admin';
  const canWrite = isGp || user?.role === 'super_admin';
  const canAbandon = canWrite;
  const [options, setOptions] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [filters, setFilters] = useState({ financial_year_id: '', status: '', gp_id: '' });
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ open: boolean; edit?: any }>({ open: false });
  const [form, setForm] = useState<any>(blank);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<{ open: boolean; id?: number; data?: any; loading?: boolean }>({ open: false });
  const [abandon, setAbandon] = useState<{ open: boolean; row?: any; reason: string }>({ open: false, reason: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), status: '', gp_id: isGp ? String(user?.office?.gp_id || '') : '' }); if (isGp) loadProfile(user?.office?.gp_id); }).catch((e) => setError(e.message)); }, []);

  const loadProfile = async (gpId: number | string) => {
    if (!gpId) { setProfile(null); return; }
    try { setProfile(await api.get(isGp ? '/gp-profile' : `/gp-profile/${gpId}`)); } catch { setProfile(null); }
  };

  const load = async (f = filters) => {
    setLoading(true); setError('');
    try {
      const q = new URLSearchParams();
      if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id);
      if (f.status) q.set('status', f.status);
      if (f.gp_id) q.set('gp_id', f.gp_id);
      const d = await api.get(`/activities?${q.toString()}`); setRows(d.data || []);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters]);

  const statuses = ['Draft', 'Plan Pending', 'Plan Approved', 'Technical Approved', 'Administrative Approval Pending', 'Work Ongoing', 'Work Completed', 'Inspection Pending', 'Inspection Completed', 'Final Bill Submitted', 'Payment Processed', 'Abandoned'];
  const total = useMemo(() => rows.reduce((s, r) => s + Number(r.estimated_amount || 0), 0), [rows]);

  const openAdd = () => {
    if (!isGp && !filters.gp_id && options?.gram_panchayats?.length === 1) filters.gp_id = String(options.gram_panchayats[0].id);
    const gpId = filters.gp_id || (isGp ? String(user?.office?.gp_id || '') : '');
    setForm({ ...blank, gp_id: gpId, financial_year_id: filters.financial_year_id, fund_id: String(options?.funds[0]?.id || ''), sansad_id: String(profile?.sansads?.[0]?.id || '') });
    setFiles([]); setModal({ open: true });
    if (gpId) loadProfile(gpId);
  };
  const openEdit = async (row: any) => {
    try {
      const d = await api.get(`/activities/${row.id}`); const a = d.activity || row;
      if (isGp) await loadProfile(a.gp_id);
      setForm({ gp_id: String(a.gp_id), name: a.name || '', description: a.description || '', financial_year_id: String(a.financial_year_id), plan_type: a.plan_type || 'Annual', fund_id: String(a.fund_id), sansad_id: String(a.sansad_id), scheme_category: a.scheme_category || '', estimated_amount: String(a.estimated_amount ?? ''), location: a.location || '', latitude: a.latitude ?? '', longitude: a.longitude ?? '', beneficiary_details: a.beneficiary_details || '', technical_details: a.technical_details || '', action: 'draft' });
      setFiles([]); setModal({ open: true, edit: a });
    } catch (e: any) { toast.error(e.message); }
  };
  const save = async () => {
    if (!form.gp_id) { toast.error('Select a Gram Panchayat.'); return; }
    if (!form.name.trim()) { toast.error('Activity name is required.'); return; }
    if (!form.sansad_id) { toast.error('Select a Sansad.'); return; }
    if (!form.estimated_amount || Number(form.estimated_amount) <= 0) { toast.error('Enter a valid estimated amount.'); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => { if (v !== '' && v !== null && v !== undefined) fd.append(k, String(v)); });
      files.forEach((f) => fd.append('supporting_documents[]', f));
      let d;
      if (modal.edit) { fd.append('_method', 'PUT'); d = await api.form(`/activities/${modal.edit.id}`, fd); }
      else d = await api.form('/activities', fd);
      toast.success(d.message || 'Activity saved.'); setModal({ open: false }); load();
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };
  const remove = async (row: any) => {
    if (!confirm(`Delete activity ${row.activity_code} – ${row.name}? This cannot be undone.`)) return;
    try { const d = await api.del(`/activities/${row.id}`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); }
  };
  const submit = async (row: any) => {
    if (!confirm(`Submit ${row.activity_code} for Plan Approval? It will no longer be editable while pending.`)) return;
    try { const d = await api.post(`/activities/${row.id}/submit`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); }
  };
  const doAbandon = async () => {
    if (abandon.reason.trim().length < 5) { toast.error('Give a reason of at least 5 characters.'); return; }
    setBusy(true);
    try { const d = await api.post(`/activities/${abandon.row.id}/abandon`, { reason: abandon.reason.trim() }); toast.success(d.message); setAbandon({ open: false, reason: '' }); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const openDetail = async (row: any) => {
    setDetail({ open: true, id: row.id, loading: true });
    try { const d = await api.get(`/activities/${row.id}`); setDetail({ open: true, id: row.id, data: d, loading: false }); }
    catch (e: any) { toast.error(e.message); setDetail({ open: false }); }
  };
  const exportExcel = async () => {
    try {
      const q = new URLSearchParams(); if (filters.financial_year_id) q.set('financial_year_id', filters.financial_year_id); if (filters.gp_id) q.set('gp_id', filters.gp_id);
      const name = await fetchFile(`/activities/export?${q.toString()}`, { fallbackName: 'Activities.xlsx' }); toast.success(`Excel exported: ${name}`);
    } catch (e: any) { toast.error(e.message); }
  };
  const docDownload = async (id: number, name?: string) => { try { await fetchFile(`/documents/${id}/download`, { fallbackName: name || 'document.pdf' }); } catch (e: any) { toast.error(e.message); } };

  const editable = (r: any) => canWrite && ['Draft', 'Plan Pending'].includes(r.status);
  const abandonable = (r: any) => canAbandon && !['Draft', 'Plan Pending', 'Abandoned', 'Payment Processed'].includes(r.status);

  return (
    <div>
      <PageHeader title="Activities" subtitle="Plan, estimate and track every GP activity. Only Draft and Plan Pending activities can be edited or deleted. Approved activities can only be abandoned with a reason." icon={<ClipboardList className="w-5 h-5" />}
        actions={<><Button variant="secondary" onClick={exportExcel}><FileSpreadsheet className="w-4 h-4" /> Export Excel</Button>{canWrite && <Button onClick={openAdd}><Plus className="w-4 h-4" /> Add activity</Button>}</>} />
      <Card className="p-4 mb-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
          <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => { setFilters({ ...filters, gp_id: e.target.value }); if (!isGp) loadProfile(e.target.value); }} disabled={isGp}><option value="">All GPs in my jurisdiction</option>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
          <Field label="Status"><Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option>{statuses.map((s) => <option key={s}>{s}</option>)}</Select></Field>
        </div>
      </Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-orange-100 flex flex-wrap items-center justify-between gap-2"><div className="text-sm font-bold text-slate-800">Activities <span className="text-slate-400 font-normal">({rows.length})</span></div><div className="text-sm"><span className="text-slate-500">Estimated value: </span><span className="font-bold text-gov-900">{money(total)}</span></div></div>
        {loading ? <Spinner /> : rows.length === 0 ? <EmptyState title="No activities found" text="Change the filters, or add a new activity if you are a GP Admin." /> : (
          <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr><th>Activity</th><th>GP / Sansad</th><th>Fund / Sector</th><th className="text-right">Estimate</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>{rows.map((r: any) => (
              <tr key={r.id}>
                <td className="max-w-[300px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div>{r.location && <div className="text-[11px] text-slate-500 mt-1 flex items-start gap-1"><MapPin className="w-3 h-3 mt-0.5 shrink-0" />{r.location}</div>}</td>
                <td className="text-[12px]">{r.gp_name || options?.gram_panchayats.find((g: any) => g.id === r.gp_id)?.name}<div className="text-[11px] text-slate-500">{r.sansad_number ? `Sansad ${r.sansad_number}` : ''}{r.sansad_name ? ` · ${r.sansad_name}` : ''}</div><div className="text-[11px] text-slate-400">{r.fy_name || options?.financial_years.find((f: any) => f.id === r.financial_year_id)?.name}</div></td>
                <td className="text-[12px]">{r.fund_name}<div className="text-[11px] text-slate-500">{r.scheme_category || '—'}</div><div className="text-[11px] text-slate-400">{r.plan_type}</div></td>
                <td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td><div className="flex flex-wrap justify-end gap-1">
                  <button onClick={() => openDetail(r)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-900" title="View activity details"><Eye className="w-4 h-4" /></button>
                  {editable(r) && <><button onClick={() => openEdit(r)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-800" title="Edit activity"><Pencil className="w-4 h-4" /></button>{r.status === 'Draft' && <button onClick={() => submit(r)} className="p-1.5 rounded-lg text-gov-700 hover:bg-gov-50" title="Submit for plan approval"><Send className="w-4 h-4" /></button>}<button onClick={() => remove(r)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" title="Delete activity"><Trash2 className="w-4 h-4" /></button></>}
                  {abandonable(r) && <button onClick={() => setAbandon({ open: true, row: r, reason: '' })} className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 hover:text-red-700" title="Abandon approved activity"><Ban className="w-4 h-4" /></button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
      <p className="text-[11px] text-slate-500 mt-3">Workflow: Draft → Plan Pending → Plan Approved → Technical Approved → Administrative Approval Pending → Work Ongoing → Work Completed → Inspection Pending → Inspection Completed → Final Bill Submitted → Payment Processed. An abandoned activity is never reused.</p>

      {/* Add / edit modal */}
      <Modal open={modal.open} onClose={() => setModal({ open: false })} title={modal.edit ? `Edit activity ${modal.edit.activity_code}` : 'Add new activity'} subtitle={modal.edit ? 'Only Draft or Plan Pending activities can be edited.' : 'The activity code is generated automatically from the GP code, financial year and sequence.'} size="xl"
        footer={<><Button variant="outline" onClick={() => setModal({ open: false })}>Cancel</Button><Button variant="secondary" loading={saving} onClick={() => { setForm({ ...form, action: 'draft' }); setTimeout(save, 0); }}>Save as draft</Button><Button loading={saving} onClick={() => { setForm({ ...form, action: 'submit' }); setTimeout(save, 0); }}><Send className="w-4 h-4" /> Save & submit for plan approval</Button></>}>
        {!profile && form.gp_id && <Alert kind="warn" className="mb-3">Sansads are not loaded yet for the selected Gram Panchayat. Select the GP again or add Sansads first in GP Profile.</Alert>}
        <div className="grid md:grid-cols-2 gap-3.5">
          <Field label="Gram Panchayat" required><Select value={form.gp_id} onChange={(e) => { setForm({ ...form, gp_id: e.target.value, sansad_id: '' }); loadProfile(e.target.value); }} disabled={isGp || !!modal.edit}>{!form.gp_id && <option value="">Select GP</option>}{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
          <Field label="Sansad" required><Select value={form.sansad_id} onChange={(e) => setForm({ ...form, sansad_id: e.target.value })} disabled={!form.gp_id}>{!form.sansad_id && <option value="">Select Sansad</option>}{(profile?.sansads || []).map((s: any) => <option key={s.id} value={s.id}>Sansad {s.number} – {s.name}</option>)}</Select></Field>
          <Field label="Activity / work name" required className="md:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Construction of concrete road from Primary School to Bazaar" maxLength={255} /></Field>
          <Field label="Description" className="md:col-span-2"><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Scope of work, justification and expected outcome" /></Field>
          <Field label="Financial year" required><Select value={form.financial_year_id} onChange={(e) => setForm({ ...form, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
          <Field label="Plan type"><Select value={form.plan_type} onChange={(e) => setForm({ ...form, plan_type: e.target.value })}><option>Annual</option><option>Supplementary</option></Select></Field>
          <Field label="Fund" required><Select value={form.fund_id} onChange={(e) => setForm({ ...form, fund_id: e.target.value })}>{!form.fund_id && <option value="">Select fund</option>}{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
          <Field label="Scheme category"><Select value={form.scheme_category} onChange={(e) => setForm({ ...form, scheme_category: e.target.value })}><option value="">Select sector</option>{options?.scheme_categories.map((c: string) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Estimated amount (₹)" required><Input type="number" min={1} step="0.01" value={form.estimated_amount} onChange={(e) => setForm({ ...form, estimated_amount: e.target.value })} placeholder="e.g. 350000" /></Field>
          <Field label="Work location / landmark"><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Village, Sansad, landmark" /></Field>
          <Field label="Latitude (worksite)" hint="Used for the 500 m geo-fence check during photo capture."><Input type="number" step="0.0000001" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="e.g. 22.3015" /></Field>
          <Field label="Longitude (worksite)"><Input type="number" step="0.0000001" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="e.g. 87.9215" /></Field>
          <Field label="Beneficiary details" className="md:col-span-2"><Textarea rows={2} value={form.beneficiary_details} onChange={(e) => setForm({ ...form, beneficiary_details: e.target.value })} placeholder="Beneficiaries, households or institutions covered" /></Field>
          <Field label="Technical details" className="md:col-span-2"><Textarea rows={2} value={form.technical_details} onChange={(e) => setForm({ ...form, technical_details: e.target.value })} placeholder="Specifications, length/width, material, design" /></Field>
          <Field label="Supporting documents" hint="Optional. Up to 5 files (PDF, JPG, PNG, DOC, DOCX); maximum 10 MB each; stored privately." className="md:col-span-2"><input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))} className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800 hover:file:bg-gov-100" />{files.length > 0 && <span className="block text-[11px] text-slate-500 mt-1">{files.map((f) => f.name).join(', ')}</span>}</Field>
        </div>
      </Modal>

      {/* Abandon modal */}
      <Modal open={abandon.open} onClose={() => setAbandon({ open: false, reason: '' })} title="Abandon approved activity" subtitle={abandon.row ? `${abandon.row.activity_code} – ${abandon.row.name}` : ''} size="md"
        footer={<><Button variant="outline" onClick={() => setAbandon({ open: false, reason: '' })}>Cancel</Button><Button variant="danger" loading={busy} onClick={doAbandon}><Ban className="w-4 h-4" /> Confirm abandonment</Button></>}>
        <Alert kind="warn" className="mb-3">An abandoned activity cannot be edited, deleted, continued or reused. It may be listed as an abandoned activity in a future supplementary plan. The current status is <strong>{abandon.row?.status}</strong>.</Alert>
        <Field label="Reason for abandonment" required><Textarea rows={3} value={abandon.reason} onChange={(e) => setAbandon({ ...abandon, reason: e.target.value })} placeholder="Explain why this approved activity is being abandoned (minimum 5 characters)." /></Field>
      </Modal>

      {/* Detail modal */}
      <Modal open={detail.open} onClose={() => setDetail({ open: false })} title={detail.data?.activity ? `${detail.data.activity.activity_code}` : 'Activity details'} subtitle={detail.data?.activity?.name} size="xl"
        footer={<Button variant="outline" onClick={() => setDetail({ open: false })}>Close</Button>}>
        {detail.loading || !detail.data ? <Spinner /> : (() => {
          const { activity: a, documents, transitions, technical, work_order, progress, final_bill, payment, inspection_requests } = detail.data;
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={a.status} />{a.is_abandoned ? <span className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-full px-2 py-0.5">Abandoned</span> : null}<span className="text-[11px] text-slate-500">Last updated {fmtDateTime(a.updated_at)}</span></div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 rounded-xl border border-orange-200 p-4">
                <KeyValue label="Activity code"><span className="font-mono text-[12px]">{a.activity_code}</span></KeyValue>
                <KeyValue label="Financial year">{a.fy_name || a.financial_year_id}</KeyValue>
                <KeyValue label="Fund">{a.fund_name || '—'}</KeyValue>
                <KeyValue label="Sansad">{a.sansad_number ? `Sansad ${a.sansad_number}` : a.sansad_id}</KeyValue>
                <KeyValue label="Sector / plan type">{a.scheme_category || '—'} · {a.plan_type}</KeyValue>
                <KeyValue label="Estimated amount"><span className="font-bold text-gov-900">{money(a.estimated_amount)}</span></KeyValue>
                <KeyValue label="Location" className="sm:col-span-2">{a.location || '—'}</KeyValue>
                <KeyValue label="Worksite coordinates">{a.latitude && a.longitude ? `${Number(a.latitude).toFixed(6)}, ${Number(a.longitude).toFixed(6)}` : 'Not recorded'}</KeyValue>
                {a.description && <KeyValue label="Description" className="sm:col-span-2 lg:col-span-3">{a.description}</KeyValue>}
                {a.beneficiary_details && <KeyValue label="Beneficiary details" className="sm:col-span-2 lg:col-span-3">{a.beneficiary_details}</KeyValue>}
                {a.technical_details && <KeyValue label="Technical details" className="sm:col-span-2 lg:col-span-3">{a.technical_details}</KeyValue>}
              </div>
              {documents?.length > 0 && <div><h4 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-1.5"><Paperclip className="w-4 h-4" /> Documents ({documents.length})</h4><div className="flex flex-wrap gap-2">{documents.map((d: any) => <button key={d.id} onClick={() => docDownload(d.id, d.original_name)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 bg-gov-50 border border-gov-200 rounded-lg px-2.5 py-1.5 hover:bg-gov-100"><Download className="w-3.5 h-3.5" />{d.original_name}</button>)}</div></div>}
              <div className="grid md:grid-cols-2 gap-4">
                <div><h4 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-1.5"><History className="w-4 h-4" /> Status timeline ({transitions?.length || 0})</h4>
                  <ol className="relative border-l border-orange-200 ml-2 space-y-3">{transitions?.map((t: any) => <li key={t.id} className="ml-4"><span className="absolute -left-[5px] w-2.5 h-2.5 rounded-full bg-gov-700 border-2 border-white" /><div className="text-[12px] font-semibold text-slate-800">{t.previous_status ? `${t.previous_status} → ` : ''}{t.new_status}</div><div className="text-[11px] text-slate-500">{fmtDateTime(t.created_at)}{t.user_name ? ` · ${t.user_name}` : ''}</div>{t.remarks && <div className="text-[11px] text-slate-600 mt-0.5">{t.remarks}</div>}{t.document_id && <button onClick={() => docDownload(t.document_id)} className="text-[11px] font-semibold text-gov-800 hover:underline mt-0.5">Download order document</button>}</li>)}</ol>
                </div>
                <div className="space-y-3">
                  <div className="rounded-xl border border-orange-200 p-3.5"><h4 className="font-bold text-slate-900 text-sm mb-2">Implementation & finance snapshot</h4><dl className="space-y-1.5 text-[12px]">
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Technical approval</dt><dd className="font-semibold">{technical?.status || 'Pending'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Work Order</dt><dd className="font-semibold text-right">{work_order ? `${work_order.work_order_number} · ${work_order.status}` : 'Not issued'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Progress stages</dt><dd className="font-semibold">{(progress || []).length} record(s)</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Inspection requests</dt><dd className="font-semibold">{(inspection_requests || []).length}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Final bill</dt><dd className="font-semibold text-right">{final_bill ? `${final_bill.bill_number} · ${money(final_bill.amount)}` : 'Not submitted'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Payment</dt><dd className="font-semibold text-right">{payment ? `${money(payment.amount)} · ${payment.reference_number}` : 'Not processed'}</dd></div>
                  </dl></div>
                  {(progress || []).length > 0 && <div className="rounded-xl border border-orange-200 p-3.5"><h4 className="font-bold text-slate-900 text-sm mb-2">Progress records</h4><div className="space-y-2">{progress.map((p: any) => <div key={p.id} className="text-[12px]"><div className="flex items-center justify-between gap-2"><span className="font-semibold">{p.stage}</span><span className={`text-[11px] font-semibold ${p.is_verified ? 'text-orange-700' : 'text-amber-700'}`}>{p.status}{p.is_public ? ' · Published' : ''}</span></div><div className="text-[11px] text-slate-500">Captured {fmtDate(p.captured_at)} · ±{Number(p.gps_accuracy || 0).toFixed(0)} m{p.distance_from_site_m != null ? ` · ${Number(p.distance_from_site_m).toFixed(0)} m from site` : ''}</div></div>)}</div></div>}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

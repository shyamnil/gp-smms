import { useEffect, useMemo, useState } from 'react';
import { api, fetchFile, money, shortMoney, fmtDate, todayISO } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner, StatusBadge, Tabs, Textarea, KeyValue } from '../components/ui';
import { CheckSquare, Download, FileText, RefreshCw, CheckCircle2, Paperclip, Info, Eye, X } from 'lucide-react';

export default function ApprovedPlansPage() {
  const { user } = useAuth(); const toast = useToast();
  const canApprove = ['super_admin', 'state_admin', 'district_admin', 'subdivision_admin', 'block_admin', 'gp_admin'].includes(user?.role || '');
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ financial_year_id: '', gp_id: '' });
  const [tab, setTab] = useState('pending');
  const [pending, setPending] = useState<any[]>([]);
  const [approved, setApproved] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [approvalDate, setApprovalDate] = useState(todayISO());
  const [remarks, setRemarks] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [detail, setDetail] = useState<any>(null);

  useEffect(() => {
    api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), gp_id: '' }); }).catch((e) => setError(e.message));
  }, []);

  const load = async (f = filters) => {
    setLoading(true); setError('');
    try {
      const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.gp_id) q.set('gp_id', f.gp_id);
      const [p, a] = await Promise.all([api.get(`/activities/pending?${q.toString()}`), api.get(`/activities/approved?${q.toString()}`)]);
      setPending(p.data || []); setApproved(a.data || []); setSelected([]);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters]);

  const toggle = (id: number) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  const allSelected = pending.length > 0 && selected.length === pending.length;
  const totalSelected = useMemo(() => pending.filter((r) => selected.includes(r.id)).reduce((s, r) => s + Number(r.estimated_amount || 0), 0), [pending, selected]);

  const approve = async () => {
    if (selected.length === 0) { toast.error('Select at least one pending activity to approve.'); return; }
    if (!approvalDate) { toast.error('Approval date is required.'); return; }
    if (!confirm(`Approve ${selected.length} activity(ies) for a total of ${money(totalSelected)}?\n\nApproved activities cannot be edited or deleted afterwards.`)) return;
    setBusy(true);
    try {
      const fd = new FormData();
      selected.forEach((id) => fd.append('activity_ids[]', String(id)));
      fd.append('approval_date', approvalDate); fd.append('approval_remarks', remarks || 'Approved');
      if (file) fd.append('approval_document', file);
      const d = await api.form('/activities/approve', fd);
      toast.success(d.message || `${d.approved} activity(ies) approved.`); setRemarks(''); setFile(null); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const downloadPlan = async (gpId: number) => {
    if (!gpId || !filters.financial_year_id) { toast.error('Select a GP and financial year.'); return; }
    setDownloading(true);
    try { const name = await fetchFile(`/reports/${gpId}/annual_plan/download?financial_year_id=${filters.financial_year_id}&download=1`, { fallbackName: 'Annual-Plan.pdf', open: true }); toast.success(`Annual Plan PDF generated: ${name}`); }
    catch (e: any) { toast.error(e.message); } finally { setDownloading(false); }
  };
  const openDetail = async (id: number) => { try { setDetail(await api.get(`/activities/${id}`)); } catch (e: any) { toast.error(e.message); } };
  const docDownload = async (id: number) => { try { await fetchFile(`/documents/${id}/download`); } catch (e: any) { toast.error(e.message); } };

  const pendingTotal = pending.reduce((s, r) => s + Number(r.estimated_amount || 0), 0);
  const approvedTotal = approved.reduce((s, r) => s + Number(r.estimated_amount || 0), 0);

  return (
    <div>
      <PageHeader title="Plan Approval" subtitle="Pending annual plan activities can be approved in bulk with one common approval date and order document. Approved activities can only be abandoned, never edited or deleted." icon={<CheckSquare className="w-5 h-5" />}
        actions={<><Button variant="secondary" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button>{filters.gp_id && <Button variant="outline" loading={downloading} onClick={() => downloadPlan(Number(filters.gp_id))}><Download className="w-4 h-4" /> Annual Plan PDF</Button>}</>} />
      <Card className="p-4 mb-4"><div className="grid sm:grid-cols-2 gap-3">
        <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
        <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })}><option value="">All GPs in my jurisdiction</option>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
      </div></Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-2 pt-1"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'pending', label: 'Pending approval', count: pending.length }, { key: 'approved', label: 'Approved plan', count: approved.length }]} /></div>
        {loading ? <Spinner /> : tab === 'pending' ? (
          <>
            <div className="p-4 border-b border-orange-100 bg-orange-200/80/60">
              {!canApprove ? <Alert kind="info">Your role can view pending activities but cannot approve them.</Alert> : pending.length === 0 ? <div className="text-sm text-slate-500">No activities are pending plan approval for the selected filters.</div> : (
                <>
                  <div className="grid lg:grid-cols-[1fr_1fr_1.2fr_auto] gap-3 items-end">
                    <Field label="Approval date" required><Input type="date" max={todayISO()} value={approvalDate} onChange={(e) => setApprovalDate(e.target.value)} /></Field>
                    <Field label="Approval remarks"><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Approved by BDO in annual plan meeting" /></Field>
                    <Field label="Approval order document" hint="PDF/JPG/PNG, max 10 MB (optional but recommended)."><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800" /></Field>
                    <Button onClick={approve} loading={busy} disabled={selected.length === 0}><CheckCircle2 className="w-4 h-4" /> Approve selected ({selected.length})</Button>
                  </div>
                  {selected.length > 0 && <div className="text-[11px] text-slate-500 mt-2">Selected value: <strong className="text-gov-900">{money(totalSelected)}</strong> · {selected.length} of {pending.length} activities</div>}
                </>
              )}
            </div>
            {pending.length === 0 ? <EmptyState title="Nothing pending approval" text="All submitted activities for these filters are approved. Check the Approved plan tab." /> : (
              <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
                <thead><tr>{canApprove && <th className="w-8"><input type="checkbox" aria-label="Select all pending activities" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? pending.map((r) => r.id) : [])} className="w-4 h-4 accent-gov-700" /></th>}<th>Activity</th><th>GP / Sansad</th><th>Fund / Sector</th><th className="text-right">Estimate</th><th>Submitted</th><th></th></tr></thead>
                <tbody>{pending.map((r: any) => (
                  <tr key={r.id} className={selected.includes(r.id) ? '!bg-gov-50/70' : ''}>
                    {canApprove && <td><input type="checkbox" aria-label={`Select ${r.activity_code}`} checked={selected.includes(r.id)} onChange={() => toggle(r.id)} className="w-4 h-4 accent-gov-700" /></td>}
                    <td className="max-w-[300px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div>{r.location && <div className="text-[11px] text-slate-500 mt-1">{r.location}</div>}</td>
                    <td className="text-[12px]">{r.gp_name}<div className="text-[11px] text-slate-500">{r.block_name} Block</div><div className="text-[11px] text-slate-500">{r.sansad_number ? `Sansad ${r.sansad_number}` : ''}</div></td>
                    <td className="text-[12px]">{r.fund_name}<div className="text-[11px] text-slate-500">{r.scheme_category || '—'}</div></td>
                    <td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td>
                    <td className="text-[11px] text-slate-500 whitespace-nowrap">{fmtDate(r.updated_at)}</td>
                    <td><button onClick={() => openDetail(r.id)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-900" title="View activity"><Eye className="w-4 h-4" /></button></td>
                  </tr>
                ))}</tbody>
                <tfoot><tr><td colSpan={canApprove ? 4 : 3} className="text-right font-bold text-slate-700">Total pending value</td><td className="text-right font-bold text-gov-900 whitespace-nowrap">{money(pendingTotal)}</td><td colSpan={2} /></tr></tfoot>
              </table></div>
            )}
          </>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-orange-100 bg-orange-200/80/60 flex flex-wrap items-center justify-between gap-2"><div className="text-xs text-slate-600 flex items-center gap-1.5"><Info className="w-4 h-4 text-gov-700" /> Approved activities are read-only. Use the Activities page to abandon an approved activity with a reason.</div><div className="text-sm"><span className="text-slate-500">Approved value: </span><span className="font-bold text-gov-900">{money(approvedTotal)}</span></div></div>
            {approved.length === 0 ? <EmptyState title="No approved activities found" text="Approve pending activities, or change the financial year / GP filter." /> : (
              <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
                <thead><tr><th>Activity</th><th>GP / Sansad</th><th>Fund / Sector</th><th className="text-right">Estimate</th><th>Status</th><th>Approved on</th><th></th></tr></thead>
                <tbody>{approved.map((r: any) => (
                  <tr key={r.id}>
                    <td className="max-w-[300px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div></td>
                    <td className="text-[12px]">{r.gp_name}<div className="text-[11px] text-slate-500">{r.block_name} Block</div><div className="text-[11px] text-slate-500">{r.sansad_number ? `Sansad ${r.sansad_number}` : ''}</div></td>
                    <td className="text-[12px]">{r.fund_name}<div className="text-[11px] text-slate-500">{r.scheme_category || '—'}</div></td>
                    <td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td className="text-[12px] whitespace-nowrap">{fmtDate(r.approval_date)}</td>
                    <td><button onClick={() => openDetail(r.id)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-900" title="View activity"><Eye className="w-4 h-4" /></button></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </>
        )}
      </Card>
      <p className="text-[11px] text-slate-500 mt-3">Tip: select a single GP to download its official Annual Plan PDF. The bulk approval order can also be downloaded from Reports → Annual Plan.</p>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 no-print">
          <div className="absolute inset-0 bg-slate-950/55" onClick={() => setDetail(null)} />
          <div className="relative bg-orange-100 border border-orange-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-orange-200 flex items-start justify-between gap-3 bg-orange-200/80"><div><div className="text-[11px] font-mono text-gov-800">{detail.activity?.activity_code}</div><h3 className="font-bold text-slate-900">{detail.activity?.name}</h3></div><button onClick={() => setDetail(null)} className="p-1 text-slate-400 hover:text-slate-800"><X className="w-5 h-5" /></button></div>
            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div className="grid sm:grid-cols-2 gap-4"><KeyValue label="Status"><StatusBadge status={detail.activity?.status} /></KeyValue><KeyValue label="Estimated amount">{money(detail.activity?.estimated_amount)}</KeyValue><KeyValue label="Financial year">{detail.activity?.fy_name || '—'}</KeyValue><KeyValue label="Sector / type">{detail.activity?.scheme_category || '—'} · {detail.activity?.plan_type}</KeyValue><KeyValue label="Location" className="sm:col-span-2">{detail.activity?.location || '—'}</KeyValue><KeyValue label="Description" className="sm:col-span-2">{detail.activity?.description || '—'}</KeyValue></div>
              <div><h4 className="font-bold text-sm mb-2">Status timeline</h4><ol className="space-y-2">{detail.transitions?.map((t: any) => <li key={t.id} className="text-[12px] rounded-lg bg-orange-200/80 px-3 py-2"><span className="font-semibold text-slate-800">{t.previous_status ? `${t.previous_status} → ` : ''}{t.new_status}</span><span className="text-slate-500"> · {fmtDate(t.created_at)}{t.user_name ? ` · ${t.user_name}` : ''}</span>{t.remarks && <div className="text-slate-600 mt-0.5">{t.remarks}</div>}{t.document_id && <button onClick={() => docDownload(t.document_id)} className="text-gov-800 font-semibold hover:underline mt-0.5 inline-flex items-center gap-1"><Paperclip className="w-3 h-3" /> Order document</button>}</li>)}</ol></div>
              {detail.documents?.length > 0 && <div><h4 className="font-bold text-sm mb-2">Documents</h4><div className="flex flex-wrap gap-2">{detail.documents.map((d: any) => <button key={d.id} onClick={() => docDownload(d.id)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 bg-gov-50 border border-gov-200 rounded-lg px-2.5 py-1.5"><Paperclip className="w-3.5 h-3.5" /> {d.original_name || d.title || 'Document'}</button>)}</div></div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

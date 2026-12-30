import { useEffect, useState } from 'react';
import { api, fetchFile, money, shortMoney, fmtDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { canTechnical } from '../lib/roles';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea, KeyValue } from '../components/ui';
import { Wrench, RefreshCw, Paperclip, CheckCircle2, XCircle, Download, Upload, FileText } from 'lucide-react';

export default function TechnicalPage() {
  const { user } = useAuth(); const toast = useToast();
  const allowed = canTechnical(user?.role);
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ financial_year_id: '', gp_id: '', technical_status: '' });
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<any>(null);
  const [remarks, setRemarks] = useState('');
  const [nit, setNit] = useState<File | null>(null);
  const [est, setEst] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), gp_id: '', technical_status: '' }); }).catch((e) => setError(e.message)); }, []);
  const load = async (f = filters) => {
    setLoading(true); setError('');
    try { const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.gp_id) q.set('gp_id', f.gp_id); if (f.technical_status) q.set('technical_status', f.technical_status); const d = await api.get(`/implementation/technical?${q.toString()}`); setRows(d.data || []); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters]);

  const open = (r: any) => { setModal(r); setRemarks(''); setNit(null); setEst(null); };
  const act = async (action: 'approve' | 'reject') => {
    if (action === 'approve') {
      const hasNit = nit || modal?.nit_document_id; const hasEst = est || modal?.estimate_document_id;
      if (!hasNit || !hasEst) { toast.error('Upload both the NIT document and the technical estimate before approving.'); return; }
    }
    if (action === 'reject' && !remarks.trim()) { toast.error('Add remarks explaining the rejection.'); return; }
    if (action === 'approve' && !confirm(`Grant technical approval for ${modal.activity_code} – ${money(modal.estimated_amount)}? The activity will move to Technical Approved.`)) return;
    setBusy(true);
    try { const fd = new FormData(); fd.append('action', action); if (remarks) fd.append('remarks', remarks); if (nit) fd.append('nit_document', nit); if (est) fd.append('estimate_document', est); const d = await api.form(`/implementation/technical/${modal.id}`, fd); toast.success(d.message); setModal(null); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const docDownload = async (id: number, name?: string) => { try { await fetchFile(`/documents/${id}/download`, { fallbackName: name || 'document.pdf' }); } catch (e: any) { toast.error(e.message); } };

  return (
    <div>
      <PageHeader title="Technical Approval" subtitle="Block or higher technical authority checks the NIT and technical estimate of Plan Approved activities. Approval moves an activity to Technical Approved; rejection returns it for correction." icon={<Wrench className="w-5 h-5" />} actions={<Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button>} />
      {!allowed && <Alert kind="warn" className="mb-4">Your role can see technical approval status but cannot approve or reject. Technical approval is done by Block Admin or a higher authority.</Alert>}
      <Card className="p-4 mb-4"><div className="grid sm:grid-cols-3 gap-3">
        <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
        <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })}><option value="">All GPs in my jurisdiction</option>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
        <Field label="Technical status"><Select value={filters.technical_status} onChange={(e) => setFilters({ ...filters, technical_status: e.target.value })}><option value="">All</option><option value="Pending">Pending</option><option value="Approved">Approved</option><option value="Rejected">Rejected</option></Select></Field>
      </div></Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between"><div className="text-sm font-bold text-slate-800">Plan Approved activities <span className="text-slate-400 font-normal">({rows.length})</span></div><div className="text-xs text-slate-500">Pending: {rows.filter((r) => !r.technical_status || r.technical_status === 'Pending').length}</div></div>
        {loading ? <Spinner /> : rows.length === 0 ? <EmptyState title="No Plan Approved activities found" text="Approve pending annual plan activities first, or change the filters." /> : (
          <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr><th>Activity</th><th>GP / Sansad</th><th>Fund</th><th className="text-right">Estimate</th><th>Status</th><th>Technical approval</th><th>Documents</th><th className="text-right">Action</th></tr></thead>
            <tbody>{rows.map((r: any) => {
              const ts = r.technical_status || 'Pending'; const canAct = allowed && r.status === 'Plan Approved';
              return <tr key={r.id}>
                <td className="max-w-[280px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div><div className="text-[11px] text-slate-500 mt-0.5">{r.fy_name}{r.updated_at ? ` · ${fmtDate(r.updated_at)}` : ''}</div></td>
                <td className="text-[12px]">{r.gp_name}<div className="text-[11px] text-slate-500">{r.block_name} Block{r.sansad_number ? ` · Sansad ${r.sansad_number}` : ''}</div></td>
                <td className="text-[12px]">{r.fund_name}<div className="text-[11px] text-slate-500">{r.scheme_category || '—'}</div></td>
                <td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td><StatusBadge status={ts} />{r.technical_remarks && <div className="text-[10.5px] text-slate-500 mt-1 max-w-[170px]">{r.technical_remarks}</div>}</td>
                <td>{r.nit_document_id || r.estimate_document_id ? <div className="space-y-1">{r.nit_document_id && <button onClick={() => docDownload(r.nit_document_id, r.nit_name)} className="block text-[11px] font-semibold text-gov-800 hover:underline">NIT: {r.nit_name || 'Download'}</button>}{r.estimate_document_id && <button onClick={() => docDownload(r.estimate_document_id, r.estimate_name)} className="block text-[11px] font-semibold text-gov-800 hover:underline">Estimate: {r.estimate_name || 'Download'}</button>}</div> : <span className="text-[11px] text-slate-400">Not uploaded</span>}</td>
                <td className="text-right">{canAct ? <Button size="sm" variant={ts === 'Pending' ? 'primary' : 'outline'} onClick={() => open(r)}><Wrench className="w-3.5 h-3.5" /> {ts === 'Pending' ? 'Review' : 'Re-review'}</Button> : <span className="text-[11px] text-slate-400">{r.status !== 'Plan Approved' ? (ts === 'Pending' ? 'Awaiting plan/work stage' : ts) : 'View only'}</span>}</td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </Card>
      <p className="text-[11px] text-slate-500 mt-3">Both the NIT document and the technical estimate are required before granting approval. Files are stored privately and are downloadable only by authorised users.</p>

      <Modal open={!!modal} onClose={() => setModal(null)} title="Technical approval review" subtitle={modal ? `${modal.activity_code} · ${modal.name}` : ''} size="lg"
        footer={<><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={() => act('reject')}><XCircle className="w-4 h-4" /> Reject</Button><Button loading={busy} onClick={() => act('approve')}><CheckCircle2 className="w-4 h-4" /> Approve technical estimate</Button></>}>
        {modal && <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4 rounded-xl border border-orange-200 p-4"><KeyValue label="Gram Panchayat">{modal.gp_name} GP</KeyValue><KeyValue label="Sansad">{modal.sansad_number ? `Sansad ${modal.sansad_number} – ${modal.sansad_name}` : '—'}</KeyValue><KeyValue label="Fund">{modal.fund_name || '—'}</KeyValue><KeyValue label="Estimated amount"><span className="font-bold text-gov-900">{money(modal.estimated_amount)}</span></KeyValue><KeyValue label="Sector / plan type">{modal.scheme_category || '—'} · {modal.plan_type}</KeyValue><KeyValue label="Current status"><StatusBadge status={modal.status} /></KeyValue><KeyValue label="Location" className="sm:col-span-3">{modal.location || '—'}</KeyValue></div>
          {(modal.nit_document_id || modal.estimate_document_id) && <div><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">Existing documents</h4><div className="flex flex-wrap gap-2">{modal.nit_document_id && <button onClick={() => docDownload(modal.nit_document_id, modal.nit_name)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 bg-gov-50 border border-gov-200 rounded-lg px-2.5 py-1.5"><Paperclip className="w-3.5 h-3.5" /> NIT: {modal.nit_name || 'Download'}</button>}{modal.estimate_document_id && <button onClick={() => docDownload(modal.estimate_document_id, modal.estimate_name)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 bg-gov-50 border border-gov-200 rounded-lg px-2.5 py-1.5"><Paperclip className="w-3.5 h-3.5" /> Estimate: {modal.estimate_name || 'Download'}</button>}</div></div>}
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="NIT document (PDF / image)" hint="Required for approval unless already uploaded. Max 10 MB."><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setNit(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800" />{nit && <span className="text-[11px] text-slate-500 mt-1 block">{nit.name}</span>}</Field>
            <Field label="Technical estimate (PDF / image)" hint="Required for approval unless already uploaded. Max 10 MB."><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setEst(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800" />{est && <span className="text-[11px] text-slate-500 mt-1 block">{est.name}</span>}</Field>
          </div>
          <Field label="Remarks"><Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Technical observations, conditions or rejection reason" /></Field>
        </div>}
      </Modal>
    </div>
  );
}

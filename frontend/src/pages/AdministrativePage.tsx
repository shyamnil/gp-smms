import { useEffect, useState } from 'react';
import { api, fetchFile, money, shortMoney, fmtDate, todayISO } from '../lib/api';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea, KeyValue } from '../components/ui';
import { FileSignature, RefreshCw, Paperclip, Send, Save, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function AdministrativePage() {
  const toast = useToast();
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ financial_year_id: '', gp_id: '', administrative_status: '' });
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<any>(null);
  const [form, setForm] = useState({ work_order_number: '', work_order_date: todayISO(), amount: '', remarks: '' });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), gp_id: '', administrative_status: '' }); }).catch((e) => setError(e.message)); }, []);
  const load = async (f = filters) => {
    setLoading(true); setError('');
    try { const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.gp_id) q.set('gp_id', f.gp_id); if (f.administrative_status) q.set('administrative_status', f.administrative_status); const d = await api.get(`/implementation/administrative?${q.toString()}`); setRows(d.data || []); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters]);

  const open = (r: any) => {
    setForm({ work_order_number: r.work_order_number || `WO/${r.gp_code || 'GP'}/${String(r.fy_name || '').replace('-', '')}/${r.activity_code?.split('-').pop() || '001'}`, work_order_date: r.work_order_date || todayISO(), amount: String(r.work_order_amount || r.estimated_amount || ''), remarks: r.administrative_remarks || '' });
    setFile(null); setModal(r);
  };
  const save = async (action: 'draft' | 'submit') => {
    if (!form.work_order_number.trim()) { toast.error('Work Order number is required.'); return; }
    if (!form.work_order_date) { toast.error('Work Order date is required.'); return; }
    if (action === 'submit' && !file && !modal.work_order_document_id) { toast.error('Upload the signed Work Order document before submitting.'); return; }
    if (action === 'submit' && !confirm(`Issue Work Order ${form.work_order_number} for ${money(form.amount || modal.estimated_amount)}?\n\nThe activity will move to Work Ongoing and the Work Order cannot be changed after that.`)) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('action', action); fd.append('work_order_number', form.work_order_number.trim()); fd.append('work_order_date', form.work_order_date); if (form.amount) fd.append('amount', String(form.amount)); if (form.remarks) fd.append('remarks', form.remarks); if (file) fd.append('work_order_document', file);
      const d = await api.form(`/implementation/work-order/${modal.id}`, fd); toast.success(d.message); setModal(null); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const docDownload = async (id: number, name?: string) => { try { await fetchFile(`/documents/${id}/download`, { fallbackName: name || 'work-order.pdf' }); } catch (e: any) { toast.error(e.message); } };

  return (
    <div>
      <PageHeader title="Administrative Approval & Work Order" subtitle="After technical approval, prepare and issue the Work Order. Submitting a Work Order with the signed copy moves the activity to Work Ongoing and unlocks geo-tagged progress capture." icon={<FileSignature className="w-5 h-5" />} actions={<Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button>} />
      <Card className="p-4 mb-4"><div className="grid sm:grid-cols-3 gap-3">
        <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
        <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })}><option value="">All GPs in my jurisdiction</option>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
        <Field label="Work Order / administrative status"><Select value={filters.administrative_status} onChange={(e) => setFilters({ ...filters, administrative_status: e.target.value })}><option value="">All</option><option value="Pending">Pending / draft</option><option value="Submitted">Submitted</option></Select></Field>
      </div></Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between"><div className="text-sm font-bold text-slate-800">Technically approved activities <span className="text-slate-400 font-normal">({rows.length})</span></div><div className="text-xs text-slate-500">Awaiting Work Order: {rows.filter((r) => ['Technical Approved', 'Administrative Approval Pending'].includes(r.status)).length}</div></div>
        {loading ? <Spinner /> : rows.length === 0 ? <EmptyState title="No technically approved activities found" text="Grant technical approval to Plan Approved activities first." /> : (
          <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr><th>Activity</th><th>GP / Block</th><th>Fund</th><th className="text-right">Estimate</th><th>Activity status</th><th>Work Order</th><th>Signed copy</th><th className="text-right">Action</th></tr></thead>
            <tbody>{rows.map((r: any) => {
              const canEdit = ['Technical Approved', 'Administrative Approval Pending'].includes(r.status);
              return <tr key={r.id}>
                <td className="max-w-[280px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div><div className="text-[11px] text-slate-500 mt-0.5">{r.fy_name} · {r.sansad_number ? `Sansad ${r.sansad_number}` : ''}</div></td>
                <td className="text-[12px]">{r.gp_name}<div className="text-[11px] text-slate-500">{r.block_name} Block</div></td>
                <td className="text-[12px]">{r.fund_name}<div className="text-[11px] text-slate-500">{r.scheme_category || '—'}</div></td>
                <td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="text-[12px]">{r.work_order_number ? <><div className="font-mono text-[11px] text-gov-800">{r.work_order_number}</div><div className="text-[11px] text-slate-500">{fmtDate(r.work_order_date)} · {money(r.work_order_amount)}</div><div className="text-[10.5px] text-slate-500">{r.work_order_status}</div></> : <span className="text-slate-400 text-[11px]">Not prepared</span>}</td>
                <td>{r.work_order_document_id ? <button onClick={() => docDownload(r.work_order_document_id, r.work_order_document)} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-gov-800 hover:underline"><Paperclip className="w-3.5 h-3.5" />{r.work_order_document || 'Download'}</button> : <span className="text-slate-400 text-[11px]">No</span>}</td>
                <td className="text-right">{canEdit ? <Button size="sm" variant={r.work_order_number ? 'outline' : 'primary'} onClick={() => open(r)}><FileSignature className="w-3.5 h-3.5" /> {r.work_order_number ? 'Edit Work Order' : 'Prepare Work Order'}</Button> : <span className="text-[11px] text-slate-400">Work started</span>}</td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </Card>
      <p className="text-[11px] text-slate-500 mt-3">A draft Work Order can be saved without a signed copy. Submission requires the signed Work Order document. After submission the Work Order is locked; use the Work Order Register to download the official PDF or a ZIP of selected Work Orders.</p>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal ? `${modal.work_order_number ? 'Edit' : 'Prepare'} Work Order` : 'Work Order'} subtitle={modal ? `${modal.activity_code} · ${modal.name}` : ''} size="lg"
        footer={<><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button variant="secondary" loading={busy} onClick={() => save('draft')}><Save className="w-4 h-4" /> Save draft</Button><Button loading={busy} onClick={() => save('submit')}><Send className="w-4 h-4" /> Submit & issue Work Order</Button></>}>
        {modal && <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4 rounded-xl border border-orange-200 p-4"><KeyValue label="Gram Panchayat">{modal.gp_name} GP</KeyValue><KeyValue label="Block">{modal.block_name}</KeyValue><KeyValue label="Financial year">{modal.fy_name}</KeyValue><KeyValue label="Estimated amount"><span className="font-bold text-gov-900">{money(modal.estimated_amount)}</span></KeyValue><KeyValue label="Technical status"><StatusBadge status={modal.technical_status} /></KeyValue><KeyValue label="Activity status"><StatusBadge status={modal.status} /></KeyValue></div>
          <Alert kind="warn">Submitting the Work Order moves this activity to <strong>Work Ongoing</strong>. Confirm the Work Order number, date, amount and signed copy before submission.</Alert>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Work Order number" required className="sm:col-span-2"><Input value={form.work_order_number} onChange={(e) => setForm({ ...form, work_order_number: e.target.value })} placeholder="e.g. WO/PUR-TAM-1-01/26-27/005" maxLength={80} /></Field>
            <Field label="Work Order date" required><Input type="date" max={todayISO()} value={form.work_order_date} onChange={(e) => setForm({ ...form, work_order_date: e.target.value })} /></Field>
            <Field label="Work Order amount (₹)" hint="Leave as estimated amount unless the work order value differs."><Input type="number" min={1} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field label="Signed Work Order document" hint={modal.work_order_document_id ? `Existing: ${modal.work_order_document}. Upload a new file only to replace it.` : 'Required for submission. PDF / JPG / PNG; max 10 MB.'} className="sm:col-span-2"><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800" />{file && <span className="text-[11px] text-slate-500 mt-1 block">{file.name}</span>}{modal.work_order_document_id && !file && <button type="button" onClick={() => docDownload(modal.work_order_document_id, modal.work_order_document)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-gov-800 hover:underline"><Paperclip className="w-3.5 h-3.5" /> Download existing signed copy</button>}</Field>
            <Field label="Remarks" className="sm:col-span-2"><Textarea rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Administrative approval remarks / conditions" /></Field>
          </div>
        </div>}
      </Modal>
    </div>
  );
}

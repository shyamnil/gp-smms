import { useEffect, useMemo, useState } from 'react';
import { api, fetchFile, money, todayISO, fmtDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, Textarea } from '../components/ui';
import { Wallet, Plus, Pencil, Trash2, FileDown, RefreshCw, Paperclip } from 'lucide-react';

const blank = { gp_id: '', financial_year_id: '', fund_id: '', amount: '', sanction_number: '', sanction_date: todayISO(), remarks: '' };

export default function BudgetsPage() {
  const { user } = useAuth(); const toast = useToast();
  const canEdit = user?.role === 'gp_admin' || user?.role === 'super_admin';
  const isGp = user?.role === 'gp_admin';
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ gp_id: '', financial_year_id: '', fund_id: '' });
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ open: boolean; edit?: any }>({ open: false });
  const [form, setForm] = useState<any>(blank);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    api.get('/options').then((o) => {
      setOptions(o);
      const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0];
      setFilters({ gp_id: isGp ? String(user?.office?.gp_id || '') : String(o.gram_panchayats[0]?.id || ''), financial_year_id: String(fy?.id || ''), fund_id: '' });
    }).catch((e) => setError(e.message));
  }, []);

  const load = async (f = filters) => {
    if (!f.gp_id && !f.financial_year_id) return;
    setLoading(true); setError('');
    try {
      const q = new URLSearchParams();
      if (f.gp_id) q.set('gp_id', f.gp_id); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.fund_id) q.set('fund_id', f.fund_id);
      const d = await api.get(`/budgets?${q.toString()}`);
      setRows(d.data || []);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id && filters.gp_id) load(); }, [filters]);

  const total = useMemo(() => rows.reduce((s, r) => s + Number(r.amount || 0), 0), [rows]);

  const openAdd = () => {
    const fy = filters.financial_year_id || String(options?.financial_years.find((f: any) => f.is_active)?.id || '');
    setForm({ ...blank, gp_id: filters.gp_id, financial_year_id: fy, fund_id: filters.fund_id || String(options?.funds[0]?.id || '') });
    setFile(null); setModal({ open: true });
  };
  const openEdit = (b: any) => {
    setForm({ gp_id: String(b.gp_id), financial_year_id: String(b.financial_year_id), fund_id: String(b.fund_id), amount: String(b.amount), sanction_number: b.sanction_number || '', sanction_date: b.sanction_date || todayISO(), remarks: b.remarks || '', id: b.id });
    setFile(null); setModal({ open: true, edit: b });
  };
  const save = async () => {
    if (!form.gp_id) { toast.error('Select a Gram Panchayat.'); return; }
    if (!form.amount || Number(form.amount) <= 0) { toast.error('Enter a valid budget amount.'); return; }
    if (!form.sanction_number.trim()) { toast.error('Sanction number is required.'); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      ['gp_id', 'financial_year_id', 'fund_id', 'amount', 'sanction_number', 'sanction_date'].forEach((k) => fd.append(k, String(form[k])));
      if (form.remarks) fd.append('remarks', form.remarks);
      if (file) fd.append('sanction_document', file);
      let d;
      if (modal.edit) { fd.append('_method', 'PUT'); d = await api.form(`/budgets/${modal.edit.id}`, fd); }
      else d = await api.form('/budgets', fd);
      toast.success(d.message); setModal({ open: false }); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const remove = async (b: any) => {
    if (!confirm(`Delete budget entry ${b.sanction_number} (${money(b.amount)})?`)) return;
    try { const d = await api.del(`/budgets/${b.id}`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); }
  };
  const form36 = async () => {
    if (!filters.gp_id || !filters.financial_year_id) { toast.error('Select a GP and financial year.'); return; }
    setDownloading(true);
    try { const name = await fetchFile(`/budgets/form36/${filters.gp_id}/${filters.financial_year_id}`, { fallbackName: 'Form-36.pdf', open: true }); toast.success(`Form 36 generated: ${name}`); }
    catch (e: any) { toast.error(e.message); } finally { setDownloading(false); }
  };
  const docDownload = async (docId: number) => { try { await fetchFile(`/documents/${docId}/download`); } catch (e: any) { toast.error(e.message); } };

  const fundName = (id: any) => options?.funds.find((f: any) => Number(f.id) === Number(id))?.name || '—';

  return (
    <div>
      <PageHeader title="Budgets & Form 36" subtitle="Fund-wise budget sanctions for the Gram Panchayat. Form 36 is generated from these entries for the selected financial year." icon={<Wallet className="w-5 h-5" />}
        actions={<><Button variant="secondary" onClick={form36} loading={downloading}><FileDown className="w-4 h-4" /> Download Form 36</Button>{canEdit && <Button onClick={openAdd}><Plus className="w-4 h-4" /> Add budget entry</Button>}</>} />
      <Card className="p-4 mb-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })} disabled={isGp}>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
          <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
          <Field label="Fund"><Select value={filters.fund_id} onChange={(e) => setFilters({ ...filters, fund_id: e.target.value })}><option value="">All funds</option>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
        </div>
      </Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-orange-100 flex flex-wrap items-center justify-between gap-2"><div className="text-sm font-bold text-slate-800">Budget entries <span className="text-slate-400 font-normal">({rows.length})</span></div><div className="text-sm"><span className="text-slate-500">Total sanctioned: </span><span className="font-bold text-gov-900">{money(total)}</span></div></div>
        {loading ? <Spinner /> : rows.length === 0 ? <EmptyState title="No budget entries found" text="Add a budget sanction entry for this GP and financial year, or change the filters." /> : (
          <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr><th>Fund</th><th>Financial year</th><th>Sanction number & date</th><th className="text-right">Amount</th><th>Document</th><th>Remarks</th>{canEdit && <th className="text-right">Actions</th>}</tr></thead>
            <tbody>{rows.map((b: any) => (
              <tr key={b.id}>
                <td><div className="font-semibold text-[13px] text-slate-900">{b.fund_name || fundName(b.fund_id)}</div><div className="text-[11px] text-slate-500">{b.gp_name}</div></td>
                <td className="text-[12px] whitespace-nowrap">{b.fy_name}</td>
                <td><div className="font-mono text-[11px] text-gov-800">{b.sanction_number}</div><div className="text-[11px] text-slate-500">{fmtDate(b.sanction_date)}</div></td>
                <td className="text-right font-semibold whitespace-nowrap">{money(b.amount)}</td>
                <td>{b.sanction_document_id ? <button onClick={() => docDownload(b.sanction_document_id)} className="inline-flex items-center gap-1 text-[12px] font-semibold text-gov-800 hover:underline"><Paperclip className="w-3.5 h-3.5" /> View sanction</button> : <span className="text-slate-400 text-xs">None</span>}</td>
                <td className="text-[12px] text-slate-600 max-w-[220px]">{b.remarks || '—'}</td>
                {canEdit && <td><div className="flex justify-end gap-1"><button onClick={() => openEdit(b)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-800" title="Edit budget"><Pencil className="w-4 h-4" /></button><button onClick={() => remove(b)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" title="Delete budget"><Trash2 className="w-4 h-4" /></button></div></td>}
              </tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={3} className="text-right font-bold text-slate-700">Total</td><td className="text-right font-bold text-gov-900 whitespace-nowrap">{money(total)}</td><td colSpan={canEdit ? 3 : 2} /></tr></tfoot>
          </table></div>
        )}
      </Card>
      {!canEdit && <p className="text-[11px] text-slate-500 mt-3">Only the GP Admin of this Gram Panchayat (or Super Admin) can add, edit or delete budget entries. You can view entries and download Form 36.</p>}

      <Modal open={modal.open} onClose={() => setModal({ open: false })} title={modal.edit ? 'Edit budget entry' : 'Add budget entry'} subtitle="A sanction number cannot be repeated for the same GP, fund and year." size="md"
        footer={<><Button variant="outline" onClick={() => setModal({ open: false })}>Cancel</Button><Button loading={busy} onClick={save}>{modal.edit ? 'Update budget entry' : 'Save budget entry'}</Button></>}>
        <div className="grid sm:grid-cols-2 gap-3.5">
          <Field label="Gram Panchayat" required className="sm:col-span-2"><Select value={form.gp_id} onChange={(e) => setForm({ ...form, gp_id: e.target.value })} disabled={isGp || !!modal.edit}>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
          <Field label="Financial year" required><Select value={form.financial_year_id} onChange={(e) => setForm({ ...form, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
          <Field label="Fund" required><Select value={form.fund_id} onChange={(e) => setForm({ ...form, fund_id: e.target.value })}>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
          <Field label="Budget amount (₹)" required><Input type="number" min={1} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="e.g. 2500000" /></Field>
          <Field label="Sanction date" required><Input type="date" max={todayISO()} value={form.sanction_date} onChange={(e) => setForm({ ...form, sanction_date: e.target.value })} /></Field>
          <Field label="Sanction number / reference" required className="sm:col-span-2"><Input value={form.sanction_number} onChange={(e) => setForm({ ...form, sanction_number: e.target.value })} placeholder="e.g. FC15/2026-27/001" /></Field>
          <Field label="Sanction document (PDF / image)" hint="Optional. Maximum 10 MB. Stored privately." className="sm:col-span-2"><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800 hover:file:bg-gov-100" />{modal.edit?.sanction_document_id && !file && <span className="block text-[11px] text-slate-500 mt-1">An existing document is attached. Upload a new file only to replace it.</span>}</Field>
          <Field label="Remarks" className="sm:col-span-2"><Textarea rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Optional remarks" /></Field>
        </div>
      </Modal>
    </div>
  );
}

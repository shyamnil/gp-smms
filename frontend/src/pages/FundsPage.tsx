import { useEffect, useState } from 'react';
import { api, money, shortMoney, fmtDate, todayISO } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { canManageFunds } from '../lib/roles';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, Tabs, Textarea } from '../components/ui';
import { Landmark, Plus, Pencil, Trash2, RefreshCw, ArrowDownToLine, ArrowUpFromLine, IndianRupee, Wallet } from 'lucide-react';

export default function FundsPage() {
  const { user } = useAuth(); const toast = useToast();
  const role = user?.role || '';
  const isGp = role === 'gp_admin'; const isSuper = role === 'super_admin';
  const manageFunds = canManageFunds(role);
  const canAddReceipt = isGp || isSuper;
  const canDeleteEntry = isGp || isSuper;
  const [options, setOptions] = useState<any>(null);
  const [fyId, setFyId] = useState('');
  const [tab, setTab] = useState('funds');
  const [funds, setFunds] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any>({ data: [], total: 0 });
  const [allocations, setAllocations] = useState<any>({ data: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [fundModal, setFundModal] = useState<{ open: boolean; edit?: any }>({ open: false });
  const [fundForm, setFundForm] = useState<any>({ name: '', code: '', fund_type: 'Central', source: '', description: '', is_active: true });
  const [entryModal, setEntryModal] = useState<{ open: boolean; kind: 'receipt' | 'allocation' }>({ open: false, kind: 'receipt' });
  const [entryForm, setEntryForm] = useState<any>({ gp_id: '', financial_year_id: '', fund_id: '', amount: '', date: todayISO(), reference_number: '', source: '', remarks: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFyId(String(fy?.id || '')); }).catch((e) => setError(e.message)); }, []);
  const load = async () => {
    if (!fyId) return;
    setLoading(true); setError('');
    try {
      const q = `?financial_year_id=${fyId}`;
      const [f, r, a] = await Promise.all([api.get(`/finance/funds${q}`), api.get(`/finance/receipts${q}`), api.get(`/finance/allocations${q}`)]);
      setFunds(f.data || []); setReceipts({ data: r.data || [], total: Number(r.total || 0) }); setAllocations({ data: a.data || [], total: Number(a.total || 0) });
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (fyId) load(); }, [fyId]);

  const totals = funds.reduce((s, f) => ({ receipts: s.receipts + Number(f.receipts || 0), allocations: s.allocations + Number(f.allocations || 0), expenditure: s.expenditure + Number(f.expenditure || 0) }), { receipts: 0, allocations: 0, expenditure: 0 });

  const openFund = (f?: any) => { setFundForm(f ? { name: f.name, code: f.code, fund_type: f.fund_type, source: f.source || '', description: f.description || '', is_active: !!f.is_active } : { name: '', code: '', fund_type: 'Central', source: '', description: '', is_active: true }); setFundModal({ open: true, edit: f }); };
  const saveFund = async () => {
    if (!fundForm.name.trim() || !fundForm.code.trim() || !fundForm.fund_type) { toast.error('Name, code and fund type are required.'); return; }
    setBusy(true);
    try { const payload = { ...fundForm, name: fundForm.name.trim(), code: fundForm.code.trim(), source: fundForm.source || null, description: fundForm.description || null }; const d = fundModal.edit ? await api.put(`/finance/funds/${fundModal.edit.id}`, payload) : await api.post('/finance/funds', payload); toast.success(d.message); setFundModal({ open: false }); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const openEntry = (kind: 'receipt' | 'allocation') => {
    const gpId = isGp ? String(user?.office?.gp_id || '') : String(options?.gram_panchayats[0]?.id || '');
    setEntryForm({ gp_id: gpId, financial_year_id: fyId, fund_id: String(options?.funds[0]?.id || ''), amount: '', date: todayISO(), reference_number: '', source: '', remarks: '' });
    setEntryModal({ open: true, kind });
  };
  const saveEntry = async () => {
    const isReceipt = entryModal.kind === 'receipt';
    if (!entryForm.gp_id || !entryForm.fund_id) { toast.error('Select Gram Panchayat and fund.'); return; }
    if (!entryForm.amount || Number(entryForm.amount) <= 0) { toast.error('Enter a valid amount.'); return; }
    if (!entryForm.reference_number.trim()) { toast.error('Reference number is required.'); return; }
    setBusy(true);
    try {
      const common = { gp_id: Number(entryForm.gp_id), financial_year_id: Number(entryForm.financial_year_id), fund_id: Number(entryForm.fund_id), amount: Number(entryForm.amount), reference_number: entryForm.reference_number.trim(), remarks: entryForm.remarks || null };
      const d = isReceipt ? await api.post('/finance/receipts', { ...common, received_date: entryForm.date, source: entryForm.source || null }) : await api.post('/finance/allocations', { ...common, allocation_date: entryForm.date });
      toast.success(d.message); setEntryModal({ ...entryModal, open: false }); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const deleteReceipt = async (r: any) => { if (!confirm(`Delete fund receipt ${r.reference_number} of ${money(r.amount)}?`)) return; try { const d = await api.del(`/finance/receipts/${r.id}`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); } };
  const deleteAllocation = async (a: any) => { if (!confirm(`Delete fund allocation ${a.reference_number} of ${money(a.amount)}?`)) return; try { const d = await api.del(`/finance/allocations/${a.id}`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); } };

  const gpName = (id: any) => options?.gram_panchayats.find((g: any) => Number(g.id) === Number(id))?.name || '—';

  return (
    <div>
      <PageHeader title="Funds, Receipts & Allocations" subtitle="Fund master, money received by Gram Panchayats and fund allocations. Every receipt and allocation automatically updates the financial ledger used for expenditure and balance reporting." icon={<Landmark className="w-5 h-5" />}
        actions={<><Select value={fyId} onChange={(e) => setFyId(e.target.value)} className="!w-auto">{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select><Button variant="outline" onClick={load}><RefreshCw className="w-4 h-4" /></Button>{manageFunds && <Button variant="secondary" onClick={() => openFund()}><Plus className="w-4 h-4" /> Add fund</Button>}</>} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div className="kpi-card"><div className="flex items-center gap-2 text-slate-500"><ArrowDownToLine className="w-4 h-4 text-orange-700" /><span className="text-[11px] font-semibold uppercase tracking-wide">Funds received</span></div><div className="text-2xl font-bold text-slate-900 mt-2">{shortMoney(totals.receipts)}</div><div className="text-[11px] text-slate-400 mt-1">In selected financial year</div></div>
        <div className="kpi-card"><div className="flex items-center gap-2 text-slate-500"><ArrowUpFromLine className="w-4 h-4 text-sky-700" /><span className="text-[11px] font-semibold uppercase tracking-wide">Allocations</span></div><div className="text-2xl font-bold text-slate-900 mt-2">{shortMoney(totals.allocations)}</div><div className="text-[11px] text-slate-400 mt-1">Fund-wise allocations</div></div>
        <div className="kpi-card"><div className="flex items-center gap-2 text-slate-500"><IndianRupee className="w-4 h-4 text-orange-700" /><span className="text-[11px] font-semibold uppercase tracking-wide">Expenditure</span></div><div className="text-2xl font-bold text-slate-900 mt-2">{shortMoney(totals.expenditure)}</div><div className="text-[11px] text-slate-400 mt-1">Booked in ledger</div></div>
        <div className="kpi-card"><div className="flex items-center gap-2 text-slate-500"><Wallet className="w-4 h-4 text-gov-700" /><span className="text-[11px] font-semibold uppercase tracking-wide">Available balance</span></div><div className="text-2xl font-bold text-gov-900 mt-2">{shortMoney(totals.receipts + totals.allocations - totals.expenditure)}</div><div className="text-[11px] text-slate-400 mt-1">Receipts + allocations − expenditure</div></div>
      </div>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-2 pt-1 flex flex-wrap items-center justify-between gap-2 pr-3"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'funds', label: 'Fund master', count: funds.length }, { key: 'receipts', label: 'Fund receipts', count: receipts.data.length }, { key: 'allocations', label: 'Fund allocations', count: allocations.data.length }]} className="!border-b-0" /><div className="flex gap-2 py-2">{tab === 'receipts' && canAddReceipt && <Button size="sm" onClick={() => openEntry('receipt')}><Plus className="w-3.5 h-3.5" /> Record receipt</Button>}{tab === 'allocations' && <Button size="sm" onClick={() => openEntry('allocation')}><Plus className="w-3.5 h-3.5" /> Record allocation</Button>}</div></div>
        <div className="border-t border-orange-200" />
        {loading ? <Spinner /> : tab === 'funds' ? (
          funds.length === 0 ? <EmptyState title="No funds configured" /> : <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr><th>Fund</th><th>Code</th><th>Type / Source</th><th>Status</th><th className="text-right">Receipts</th><th className="text-right">Allocations</th><th className="text-right">Expenditure</th><th className="text-right">Balance</th>{manageFunds && <th></th>}</tr></thead>
            <tbody>{funds.map((f: any) => <tr key={f.id}><td><div className="font-semibold text-[13px] text-slate-900">{f.name}</div><div className="text-[11px] text-slate-500 max-w-[260px]">{f.description || ''}</div></td><td className="font-mono text-[11px] text-gov-800">{f.code}</td><td className="text-[12px]">{f.fund_type}<div className="text-[11px] text-slate-500">{f.source || '—'}</div></td><td><span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${f.is_active ? 'bg-orange-100 text-orange-800 border-orange-300' : 'bg-orange-100 text-slate-500 border-orange-200'}`}>{f.is_active ? 'Active' : 'Inactive'}</span></td><td className="text-right whitespace-nowrap text-[13px]">{money(f.receipts)}</td><td className="text-right whitespace-nowrap text-[13px]">{money(f.allocations)}</td><td className="text-right whitespace-nowrap text-[13px]">{money(f.expenditure)}</td><td className="text-right whitespace-nowrap text-[13px] font-bold text-gov-900">{money(Number(f.receipts) + Number(f.allocations) - Number(f.expenditure))}</td>{manageFunds && <td><button onClick={() => openFund(f)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-800" title="Edit fund"><Pencil className="w-4 h-4" /></button></td>}</tr>)}</tbody>
          </table></div>
        ) : tab === 'receipts' ? (
          <>
            <div className="px-4 py-2.5 bg-orange-100/60 border-b border-orange-100 text-xs text-slate-600 flex flex-wrap justify-between gap-2"><span>{canAddReceipt ? 'Recording receipts is limited to the GP Admin of the Gram Panchayat (or Super Admin).' : 'Only the GP Admin of the Gram Panchayat (or Super Admin) can record or delete receipts.'}</span><span>Total: <strong className="text-gov-900">{money(receipts.total)}</strong></span></div>
            {receipts.data.length === 0 ? <EmptyState title="No fund receipts recorded" text="Record money received by the Gram Panchayat for the selected financial year." /> : <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
              <thead><tr><th>Fund</th><th>Gram Panchayat</th><th>Received date</th><th>Reference number</th><th>Source</th><th className="text-right">Amount</th>{canDeleteEntry && <th></th>}</tr></thead>
              <tbody>{receipts.data.map((r: any) => <tr key={r.id}><td className="text-[12.5px] font-semibold text-slate-800">{r.fund_name}<div className="text-[11px] text-slate-500 font-normal">{r.fy_name}</div></td><td className="text-[12px]">{r.gp_name}{isGp ? '' : <div className="text-[10.5px] text-slate-400">GP ID {r.gp_id}</div>}</td><td className="text-[12px] whitespace-nowrap">{fmtDate(r.received_date)}</td><td><div className="font-mono text-[11px] text-gov-800">{r.reference_number}</div>{r.remarks && <div className="text-[11px] text-slate-500">{r.remarks}</div>}</td><td className="text-[12px] max-w-[200px]">{r.source || '—'}</td><td className="text-right font-semibold whitespace-nowrap">{money(r.amount)}</td>{canDeleteEntry && <td><button onClick={() => deleteReceipt(r)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" title="Delete receipt"><Trash2 className="w-4 h-4" /></button></td>}</tr>)}</tbody>
              <tfoot><tr><td colSpan={5} className="text-right font-bold text-slate-700">Total receipts</td><td className="text-right font-bold text-gov-900 whitespace-nowrap">{money(receipts.total)}</td>{canDeleteEntry && <td />}</tr></tfoot>
            </table></div>}
          </>
        ) : (
          <>
            <div className="px-4 py-2.5 bg-orange-100/60 border-b border-orange-100 text-xs text-slate-600 flex flex-wrap justify-between gap-2"><span>Fund allocations can be recorded by GP Admin and higher authorities in whose jurisdiction the GP lies. Only GP Admin or Super Admin can delete an allocation.</span><span>Total: <strong className="text-gov-900">{money(allocations.total)}</strong></span></div>
            {allocations.data.length === 0 ? <EmptyState title="No fund allocations recorded" text="Record fund allocations for Gram Panchayats in the selected financial year." /> : <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
              <thead><tr><th>Fund</th><th>Gram Panchayat</th><th>Allocation date</th><th>Reference number</th><th>Remarks</th><th className="text-right">Amount</th>{canDeleteEntry && <th></th>}</tr></thead>
              <tbody>{allocations.data.map((a: any) => <tr key={a.id}><td className="text-[12.5px] font-semibold text-slate-800">{a.fund_name}<div className="text-[11px] text-slate-500 font-normal">{a.fy_name}</div></td><td className="text-[12px]">{a.gp_name || gpName(a.gp_id)}</td><td className="text-[12px] whitespace-nowrap">{fmtDate(a.allocation_date)}</td><td className="font-mono text-[11px] text-gov-800">{a.reference_number}</td><td className="text-[12px] text-slate-600 max-w-[220px]">{a.remarks || '—'}</td><td className="text-right font-semibold whitespace-nowrap">{money(a.amount)}</td>{canDeleteEntry && <td><button onClick={() => deleteAllocation(a)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" title="Delete allocation"><Trash2 className="w-4 h-4" /></button></td>}</tr>)}</tbody>
              <tfoot><tr><td colSpan={5} className="text-right font-bold text-slate-700">Total allocations</td><td className="text-right font-bold text-gov-900 whitespace-nowrap">{money(allocations.total)}</td>{canDeleteEntry && <td />}</tr></tfoot>
            </table></div>}
          </>
        )}
      </Card>

      <Modal open={fundModal.open} onClose={() => setFundModal({ open: false })} title={fundModal.edit ? 'Edit fund' : 'Add new fund'} subtitle="Only State Admin or Super Admin can manage the fund master." size="md" footer={<><Button variant="outline" onClick={() => setFundModal({ open: false })}>Cancel</Button><Button loading={busy} onClick={saveFund}>{fundModal.edit ? 'Update fund' : 'Add fund'}</Button></>}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Fund name" required className="sm:col-span-2"><Input value={fundForm.name} onChange={(e) => setFundForm({ ...fundForm, name: e.target.value })} placeholder="e.g. 15th Finance Commission Grant" /></Field>
          <Field label="Fund code" required><Input value={fundForm.code} onChange={(e) => setFundForm({ ...fundForm, code: e.target.value.toUpperCase() })} placeholder="e.g. FC15" /></Field>
          <Field label="Fund type" required><Select value={fundForm.fund_type} onChange={(e) => setFundForm({ ...fundForm, fund_type: e.target.value })}><option>Central</option><option>State</option><option>Finance Commission</option><option>Centrally Sponsored</option><option>Other</option></Select></Field>
          <Field label="Source" className="sm:col-span-2"><Input value={fundForm.source} onChange={(e) => setFundForm({ ...fundForm, source: e.target.value })} placeholder="e.g. Government of India / Government of West Bengal" /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={fundForm.description} onChange={(e) => setFundForm({ ...fundForm, description: e.target.value })} /></Field>
          <label className="sm:col-span-2 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={fundForm.is_active} onChange={(e) => setFundForm({ ...fundForm, is_active: e.target.checked })} className="w-4 h-4 accent-gov-700" /> Fund is active (available for new activities and receipts)</label>
        </div>
      </Modal>

      <Modal open={entryModal.open} onClose={() => setEntryModal({ ...entryModal, open: false })} title={entryModal.kind === 'receipt' ? 'Record fund receipt' : 'Record fund allocation'} size="md" footer={<><Button variant="outline" onClick={() => setEntryModal({ ...entryModal, open: false })}>Cancel</Button><Button loading={busy} onClick={saveEntry}>{entryModal.kind === 'receipt' ? 'Save fund receipt' : 'Save fund allocation'}</Button></>}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Gram Panchayat" required className="sm:col-span-2"><Select value={entryForm.gp_id} onChange={(e) => setEntryForm({ ...entryForm, gp_id: e.target.value })} disabled={isGp}>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
          <Field label="Financial year" required><Select value={entryForm.financial_year_id} onChange={(e) => setEntryForm({ ...entryForm, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
          <Field label="Fund" required><Select value={entryForm.fund_id} onChange={(e) => setEntryForm({ ...entryForm, fund_id: e.target.value })}>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
          <Field label="Amount (₹)" required><Input type="number" min={1} step="0.01" value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: e.target.value })} placeholder="e.g. 500000" /></Field>
          <Field label={entryModal.kind === 'receipt' ? 'Received date' : 'Allocation date'} required><Input type="date" max={todayISO()} value={entryForm.date} onChange={(e) => setEntryForm({ ...entryForm, date: e.target.value })} /></Field>
          <Field label="Reference number" required className="sm:col-span-2"><Input value={entryForm.reference_number} onChange={(e) => setEntryForm({ ...entryForm, reference_number: e.target.value })} placeholder={entryModal.kind === 'receipt' ? 'e.g. RCPT/FC15/2026-27/001' : 'e.g. ALLOC/SFC/2026-27/001'} /></Field>
          {entryModal.kind === 'receipt' && <Field label="Source" className="sm:col-span-2"><Input value={entryForm.source} onChange={(e) => setEntryForm({ ...entryForm, source: e.target.value })} placeholder="e.g. Government of India" /></Field>}
          <Field label="Remarks" className="sm:col-span-2"><Textarea rows={2} value={entryForm.remarks} onChange={(e) => setEntryForm({ ...entryForm, remarks: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

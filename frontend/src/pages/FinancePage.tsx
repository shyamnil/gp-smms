import { useEffect, useState } from 'react';
import { api, fetchFile, money, shortMoney, fmtDate, todayISO } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { canProcessPayment } from '../lib/roles';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Tabs, Textarea, KeyValue } from '../components/ui';
import { IndianRupee, RefreshCw, FileText, CreditCard, Paperclip, Download, ArrowRight, CheckCircle2, Search } from 'lucide-react';

export default function FinancePage() {
  const { user } = useAuth(); const toast = useToast();
  const role = user?.role || '';
  const isGp = role === 'gp_admin'; const isSuper = role === 'super_admin';
  const canPay = canProcessPayment(role);
  const [options, setOptions] = useState<any>(null);
  const [tab, setTab] = useState('stage');
  const [filters, setFilters] = useState({ financial_year_id: '', gp_id: '', fund_id: '', stage: '', q: '' });
  const [rows, setRows] = useState<any[]>([]);
  const [history, setHistory] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [payModal, setPayModal] = useState<{ open: boolean; row?: any; kind: 'bill' | 'payment' }>({ open: false, kind: 'bill' });
  const [billForm, setBillForm] = useState({ bill_number: '', amount: '', remarks: '' });
  const [billFile, setBillFile] = useState<File | null>(null);
  const [payForm, setPayForm] = useState({ payment_date: todayISO(), reference_number: '', amount: '', remarks: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), gp_id: '', fund_id: '', stage: '', q: '' }); }).catch((e) => setError(e.message)); }, []);
  const load = async (f = filters) => {
    if (!f.financial_year_id && tab === 'history') return;
    setLoading(true); setError('');
    try {
      if (tab === 'stage') {
        const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.gp_id) q.set('gp_id', f.gp_id); if (f.fund_id) q.set('fund_id', f.fund_id); if (f.stage) q.set('stage', f.stage); if (f.q) q.set('q', f.q);
        const d = await api.get(`/finance/stage?${q.toString()}`); setRows(d.data || []);
      } else {
        const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.gp_id) q.set('gp_id', f.gp_id); if (f.fund_id) q.set('fund_id', f.fund_id);
        const d = await api.get(`/finance/history?${q.toString()}`); setHistory(d);
      }
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters, tab]);

  const openBill = (r: any) => { setBillForm({ bill_number: r.bill_number || `BILL/${r.activity_code?.split('-').pop()}/${new Date().getFullYear()}`, amount: String(r.bill_amount || r.estimated_amount || ''), remarks: r.bill_remarks || '' }); setBillFile(null); setPayModal({ open: true, row: r, kind: 'bill' }); };
  const openPay = (r: any) => { setPayForm({ payment_date: todayISO(), reference_number: '', amount: String(r.bill_amount || ''), remarks: '' }); setPayModal({ open: true, row: r, kind: 'payment' }); };
  const saveBill = async () => {
    const r = payModal.row; if (!r) return;
    if (!billForm.bill_number.trim()) { toast.error('Bill number is required.'); return; }
    if (!billForm.amount || Number(billForm.amount) <= 0) { toast.error('Enter a valid bill amount.'); return; }
    if (!billFile && !r.bill_document_id) { toast.error('Upload the final bill PDF.'); return; }
    setBusy(true);
    try { const fd = new FormData(); fd.append('bill_number', billForm.bill_number.trim()); fd.append('amount', String(billForm.amount)); if (billForm.remarks) fd.append('remarks', billForm.remarks); if (billFile) fd.append('final_bill_document', billFile); const d = await api.form(`/finance/activities/${r.id}/final-bill`, fd); toast.success(d.message); setPayModal({ open: false, kind: 'bill' }); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const savePay = async () => {
    const r = payModal.row; if (!r) return;
    if (!payForm.reference_number.trim()) { toast.error('Payment reference number is required.'); return; }
    if (!payForm.amount || Number(payForm.amount) <= 0) { toast.error('Enter a valid payment amount.'); return; }
    if (!confirm(`Process payment of ${money(payForm.amount)} to ${r.gp_name} GP for ${r.activity_code}?\n\nThe activity will move to Payment Processed.`)) return;
    setBusy(true);
    try { const d = await api.post(`/finance/activities/${r.id}/payment`, { ...payForm, amount: Number(payForm.amount) }); toast.success(d.message); setPayModal({ open: false, kind: 'payment' }); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const docDownload = async (id: number, name?: string) => { try { await fetchFile(`/documents/${id}/download`, { fallbackName: name || 'final-bill.pdf' }); } catch (e: any) { toast.error(e.message); } };

  return (
    <div>
      <PageHeader title="Final Bill & Payment" subtitle="The final bill can be submitted only after the required inspection is completed and approved. Payment is processed by the Block or a higher finance authority. Every payment moves the activity to Payment Processed." icon={<IndianRupee className="w-5 h-5" />}
        actions={<><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })} className="!w-auto">{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select><Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /></Button></>} />
      <Alert kind="info" className="mb-4">Role rules: <strong>GP Admin</strong> (or Super Admin) submits or replaces the final bill; <strong>Block Admin or higher</strong> processes the payment; the GP Admin cannot process payment. {isGp ? 'You are signed in as GP Admin.' : ''}</Alert>
      <Card className="p-4 mb-4"><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })}><option value="">All GPs in my jurisdiction</option>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
        <Field label="Fund"><Select value={filters.fund_id} onChange={(e) => setFilters({ ...filters, fund_id: e.target.value })}><option value="">All funds</option>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
        {tab === 'stage' && <Field label="Stage"><Select value={filters.stage} onChange={(e) => setFilters({ ...filters, stage: e.target.value })}><option value="">All eligible activities</option><option value="bill_pending">Final bill pending (not paid)</option><option value="payment_pending">Payment pending (bill submitted)</option><option value="paid">Paid</option></Select></Field>}
        {tab === 'stage' && <Field label="Search"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><Input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Activity code or name" className="pl-9" /></div></Field>}
      </div></Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-2 pt-1"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'stage', label: 'Final bill & payment stages', count: rows.length }, { key: 'history', label: 'Financial history & ledger' }]} /></div>
        {loading ? <Spinner /> : tab === 'stage' ? (
          rows.length === 0 ? <EmptyState title="No activities at the financial stage" text="Activities appear here after inspection is completed and approved (Inspection Completed) or after a final bill is submitted." /> : (
            <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
              <thead><tr><th>Activity</th><th>GP / Block</th><th>Fund</th><th className="text-right">Estimate</th><th>Status</th><th>Final bill</th><th>Payment</th><th className="text-right">Action</th></tr></thead>
              <tbody>{rows.map((r: any) => {
                const paid = !!r.payment_id;
                const canBill = (isGp || isSuper) && ['Inspection Completed', 'Final Bill Submitted'].includes(r.status) && !paid;
                const canPayRow = canPay && r.status === 'Final Bill Submitted' && !paid;
                return <tr key={r.id}>
                  <td className="max-w-[270px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div><div className="text-[11px] text-slate-400">{r.fy_name}</div></td>
                  <td className="text-[12px]">{r.gp_name} GP<div className="text-[11px] text-slate-500">{r.block_name} Block</div></td>
                  <td className="text-[12px]">{r.fund_name}</td>
                  <td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.estimated_amount)}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="text-[12px]">{r.bill_number ? <><div className="font-mono text-[11px] text-gov-800">{r.bill_number}</div><div className="text-[11px] text-slate-500">{money(r.bill_amount)} · {fmtDate(r.submitted_at)}</div>{r.bill_document_id && <button onClick={() => docDownload(r.bill_document_id, r.bill_document)} className="text-[11px] font-semibold text-gov-800 hover:underline inline-flex items-center gap-1"><Paperclip className="w-3 h-3" />{r.bill_document || 'Bill PDF'}</button>}</> : <span className="text-slate-400 text-[11px]">Not submitted</span>}</td>
                  <td className="text-[12px]">{paid ? <><div className="font-semibold text-emerald-800">{money(r.paid_amount)}</div><div className="text-[11px] text-slate-500">{fmtDate(r.payment_date)}</div><div className="text-[11px] font-mono text-slate-500">{r.payment_reference}</div></> : <span className="text-slate-400 text-[11px]">Not paid</span>}</td>
                  <td className="text-right">{canBill ? <Button size="sm" variant="secondary" onClick={() => openBill(r)}><FileText className="w-3.5 h-3.5" /> {r.bill_number ? 'Replace final bill' : 'Submit final bill'}</Button> : canPayRow ? <Button size="sm" onClick={() => openPay(r)}><CreditCard className="w-3.5 h-3.5" /> Process payment</Button> : paid ? <span className="text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Completed</span> : <span className="text-[11px] text-slate-400">{r.status === 'Inspection Completed' ? (isGp ? 'Submit final bill' : 'Awaiting GP final bill') : r.status === 'Final Bill Submitted' ? (isGp ? 'Awaiting Block payment' : 'Payment authority only') : '—'}</span>}</td>
                </tr>;
              })}</tbody>
            </table></div>
          )
        ) : !history ? <EmptyState title="No history data" /> : (
          <div className="p-4 sm:p-5 space-y-5">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="kpi-card"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Receipts</div><div className="text-xl font-bold text-slate-900 mt-1">{shortMoney(history.summary.receipts)}</div></div>
              <div className="kpi-card"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Allocations</div><div className="text-xl font-bold text-slate-900 mt-1">{shortMoney(history.summary.allocations)}</div></div>
              <div className="kpi-card"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Expenditure</div><div className="text-xl font-bold text-slate-900 mt-1">{shortMoney(history.summary.expenditure)}</div></div>
              <div className="kpi-card"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Balance</div><div className="text-xl font-bold text-gov-900 mt-1">{shortMoney(history.summary.balance)}</div></div>
            </div>
            <div className="grid lg:grid-cols-2 gap-5">
              <div><h3 className="font-bold text-slate-900 text-sm mb-2">Fund-wise position</h3><div className="table-wrap"><table className="table-base"><thead><tr><th>Fund</th><th className="text-right">Receipts</th><th className="text-right">Allocations</th><th className="text-right">Expenditure</th><th className="text-right">Balance</th></tr></thead><tbody>{history.by_fund.length === 0 && <tr><td colSpan={5} className="text-center text-slate-500 py-5">No ledger entries.</td></tr>}{history.by_fund.map((f: any) => <tr key={f.fund}><td className="text-[12.5px] font-semibold">{f.fund}</td><td className="text-right whitespace-nowrap text-[12.5px]">{money(f.receipts)}</td><td className="text-right whitespace-nowrap text-[12.5px]">{money(f.allocations)}</td><td className="text-right whitespace-nowrap text-[12.5px]">{money(f.expenditure)}</td><td className="text-right whitespace-nowrap text-[12.5px] font-bold text-gov-900">{money(f.balance)}</td></tr>)}</tbody></table></div></div>
              <div><h3 className="font-bold text-slate-900 text-sm mb-2">Payments made ({history.by_activity.length})</h3><div className="table-wrap"><table className="table-base"><thead><tr><th>Activity</th><th>Bill / Payment date</th><th>Reference</th><th className="text-right">Amount</th></tr></thead><tbody>{history.by_activity.length === 0 && <tr><td colSpan={4} className="text-center text-slate-500 py-5">No payments processed.</td></tr>}{history.by_activity.map((p: any) => <tr key={p.reference_number}><td><div className="text-[12.5px] font-semibold text-slate-800">{p.name}</div><div className="text-[11px] text-slate-500 font-mono">{p.activity_code} · {p.bill_number}</div></td><td className="text-[12px] whitespace-nowrap">{fmtDate(p.payment_date)}</td><td className="font-mono text-[11px]">{p.reference_number}</td><td className="text-right font-semibold whitespace-nowrap">{money(p.amount)}</td></tr>)}</tbody></table></div></div>
            </div>
            <div><h3 className="font-bold text-slate-900 text-sm mb-2">Ledger transactions ({history.transactions.length})</h3><div className="table-wrap"><table className="table-base"><thead><tr><th>Date</th><th>Type</th><th>Fund</th><th>Gram Panchayat</th><th>Activity / Reference</th><th className="text-right">Amount</th></tr></thead><tbody>{history.transactions.length === 0 && <tr><td colSpan={6} className="text-center text-slate-500 py-5">No transactions recorded.</td></tr>}{history.transactions.map((t: any) => <tr key={t.id}><td className="text-[12px] whitespace-nowrap">{fmtDate(t.transaction_date)}</td><td><span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${t.type === 'Receipt' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : t.type === 'Allocation' ? 'bg-sky-50 text-sky-800 border-sky-200' : 'bg-orange-50 text-orange-800 border-orange-200'}`}>{t.type}</span></td><td className="text-[12px]">{t.fund_name}</td><td className="text-[12px]">{t.gp_name}</td><td className="text-[12px]"><div className="font-mono text-[11px] text-slate-600">{t.activity_code || t.reference_number || '—'}</div>{t.activity_name && <div className="text-[11px] text-slate-500">{t.activity_name}</div>}{t.remarks && <div className="text-[11px] text-slate-400">{t.remarks}</div>}</td><td className="text-right font-semibold whitespace-nowrap">{money(t.amount)}</td></tr>)}</tbody></table></div></div>
          </div>
        )}
      </Card>

      <Modal open={payModal.open} onClose={() => setPayModal({ ...payModal, open: false })} title={payModal.kind === 'bill' ? 'Submit final bill' : 'Process payment'} subtitle={payModal.row ? `${payModal.row.activity_code} – ${payModal.row.name}` : ''} size="md"
        footer={<><Button variant="outline" onClick={() => setPayModal({ ...payModal, open: false })}>Cancel</Button>{payModal.kind === 'bill' ? <Button loading={busy} onClick={saveBill}><FileText className="w-4 h-4" /> Submit final bill</Button> : <Button loading={busy} onClick={savePay}><CreditCard className="w-4 h-4" /> Process payment</Button>}</>}>
        {payModal.row && payModal.kind === 'bill' ? <>
          <Alert kind="info" className="mb-3">This activity has completed the required inspection. Upload the final bill; the Block or higher finance authority will then process the payment.</Alert>
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3"><Field label="Bill number" required><Input value={billForm.bill_number} onChange={(e) => setBillForm({ ...billForm, bill_number: e.target.value })} maxLength={60} /></Field><Field label="Bill amount (₹)" required><Input type="number" min={1} step="0.01" value={billForm.amount} onChange={(e) => setBillForm({ ...billForm, amount: e.target.value })} /></Field></div>
            <Field label="Final bill document (PDF / image)" required={!payModal.row.bill_document_id} hint={payModal.row.bill_document_id ? `Existing: ${payModal.row.bill_document}. Upload a new file only to replace it.` : 'Upload the final bill PDF. Maximum 10 MB.'}><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setBillFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800" />{billFile && <span className="text-[11px] text-slate-500 mt-1 block">{billFile.name}</span>}</Field>
            <Field label="Remarks"><Textarea rows={2} value={billForm.remarks} onChange={(e) => setBillForm({ ...billForm, remarks: e.target.value })} placeholder="Optional remarks / measurement reference" /></Field>
          </div>
        </> : payModal.row ? <>
          <Alert kind="warn" className="mb-3">Confirm the payment details carefully. The payment amount must equal the submitted final bill amount of <strong>{money(payModal.row.bill_amount)}</strong>. This action moves the activity to Payment Processed.</Alert>
          <div className="space-y-3">
            <div className="rounded-lg bg-orange-100/60 border border-slate-200 p-3 text-[12px] flex flex-wrap gap-x-5 gap-y-1"><span>Bill: <strong>{payModal.row.bill_number}</strong></span><span>Bill amount: <strong>{money(payModal.row.bill_amount)}</strong></span><span>GP: <strong>{payModal.row.gp_name}</strong></span></div>
            <div className="grid sm:grid-cols-2 gap-3"><Field label="Payment date" required><Input type="date" max={todayISO()} value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} /></Field><Field label="Amount (₹)" required><Input type="number" min={1} step="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></Field></div>
            <Field label="Payment reference / UTR number" required><Input value={payForm.reference_number} onChange={(e) => setPayForm({ ...payForm, reference_number: e.target.value })} placeholder="e.g. PAY/FC15/2026-27/001" maxLength={80} /></Field>
            <Field label="Remarks"><Textarea rows={2} value={payForm.remarks} onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })} /></Field>
          </div>
        </> : null}
      </Modal>
    </div>
  );
}

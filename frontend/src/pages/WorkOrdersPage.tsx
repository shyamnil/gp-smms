import { useEffect, useMemo, useState } from 'react';
import { api, fetchFile, fetchPostFile, money, shortMoney, fmtDate } from '../lib/api';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner, StatusBadge } from '../components/ui';
import { FileText, RefreshCw, FolderArchive, Download, Search, Paperclip } from 'lucide-react';

export default function WorkOrdersPage() {
  const toast = useToast();
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ financial_year_id: '', block_id: '', gp_id: '', q: '' });
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFilters({ financial_year_id: String(fy?.id || ''), block_id: '', gp_id: '', q: '' }); }).catch((e) => setError(e.message)); }, []);
  const load = async (f = filters) => {
    setLoading(true); setError('');
    try { const q = new URLSearchParams(); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.block_id) q.set('block_id', f.block_id); if (f.gp_id) q.set('gp_id', f.gp_id); if (f.q) q.set('q', f.q); const d = await api.get(`/implementation/work-orders?${q.toString()}`); setRows(d.data || []); setTotal(d.total || 0); setSelected([]); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.financial_year_id) load(); }, [filters.financial_year_id, filters.block_id, filters.gp_id]);

  const allSelected = rows.length > 0 && selected.length === rows.length;
  const toggle = (id: number) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);

  const singlePdf = async (r: any) => { try { await fetchFile(`/activities/${r.activity_id}/work-order-pdf`, { fallbackName: `Work-Order-${r.work_order_number}.pdf`, open: true }); } catch (e: any) { toast.error(e.message); } };
  const docDownload = async (r: any) => { if (!r.document_id) { toast.info('No signed copy is attached to this Work Order.'); return; } try { await fetchFile(`/documents/${r.document_id}/download`, { fallbackName: r.document_name || 'work-order.pdf' }); } catch (e: any) { toast.error(e.message); } };
  const zip = async () => {
    if (selected.length === 0) { toast.error('Select at least one Work Order to download a ZIP.'); return; }
    if (selected.length > 50) { toast.error('Select at most 50 Work Orders in one ZIP.'); return; }
    setBusy(true);
    try { const fd = new FormData(); selected.forEach((id) => fd.append('work_order_ids[]', String(id))); const name = await fetchPostFile('/implementation/work-orders/zip', fd, 'GP-SMMS-Work-Orders.zip'); toast.success(`ZIP downloaded: ${name} (${selected.length} Work Orders)`); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Work Order Register" subtitle="All issued Work Orders in your jurisdiction. Download official Work Order PDFs (with QR verification) one by one, or select up to 50 and download a ZIP archive." icon={<FileText className="w-5 h-5" />}
        actions={<><Button variant="secondary" onClick={zip} loading={busy} disabled={selected.length === 0}><FolderArchive className="w-4 h-4" /> Download ZIP ({selected.length})</Button><Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button></>} />
      <Card className="p-4 mb-4"><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
        <Field label="Block"><Select value={filters.block_id} onChange={(e) => setFilters({ ...filters, block_id: e.target.value, gp_id: '' })}><option value="">All blocks</option>{options?.blocks.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <Field label="Gram Panchayat"><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })}><option value="">All GPs</option>{options?.gram_panchayats.filter((g: any) => !filters.block_id || String(g.block_id) === filters.block_id).map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
        <Field label="Search"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><Input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') load(); }} placeholder="WO number, activity code or name" className="pl-9" /></div></Field>
      </div></Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-orange-100 flex flex-wrap items-center justify-between gap-2"><div className="text-sm font-bold text-slate-800">Issued Work Orders <span className="text-slate-400 font-normal">({rows.length})</span></div><div className="text-sm"><span className="text-slate-500">Total value: </span><span className="font-bold text-gov-900">{money(total)}</span></div></div>
        {loading ? <Spinner /> : rows.length === 0 ? <EmptyState title="No issued Work Orders found" text="Only submitted Work Orders appear here. Change the filters, or issue a Work Order from the Work Order page." /> : (
          <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr><th className="w-8"><input type="checkbox" aria-label="Select all work orders" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])} className="w-4 h-4 accent-gov-700" /></th><th>Work Order</th><th>Activity</th><th>GP / Block</th><th>Fund</th><th className="text-right">Amount</th><th>Activity status</th><th className="text-right">Downloads</th></tr></thead>
            <tbody>{rows.map((r: any) => (
              <tr key={r.id} className={selected.includes(r.id) ? '!bg-gov-50/70' : ''}>
                <td><input type="checkbox" aria-label={`Select ${r.work_order_number}`} checked={selected.includes(r.id)} onChange={() => toggle(r.id)} className="w-4 h-4 accent-gov-700" /></td>
                <td><div className="font-mono text-[11.5px] text-gov-800 font-semibold">{r.work_order_number}</div><div className="text-[11px] text-slate-500 mt-0.5">{fmtDate(r.work_order_date)}</div></td>
                <td className="max-w-[280px]"><div className="font-semibold text-[13px] text-slate-900 leading-snug">{r.activity_name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{r.activity_code}</div></td>
                <td className="text-[12px]">{r.gp_name} GP<div className="text-[11px] text-slate-500">{r.block_name} Block</div><div className="text-[11px] text-slate-400">{r.fy_name}</div></td>
                <td className="text-[12px]">{r.fund_name || options?.funds.find((f: any) => Number(f.id) === Number(r.fund_id))?.name || '—'}</td>
                <td className="text-right font-semibold whitespace-nowrap">{shortMoney(r.amount)}</td>
                <td><StatusBadge status={r.activity_status} /></td>
                <td><div className="flex justify-end gap-1"><Button size="xs" variant="secondary" onClick={() => singlePdf(r)} title="Download official Work Order PDF"><Download className="w-3.5 h-3.5" /> PDF</Button>{r.document_id && <Button size="xs" variant="outline" onClick={() => docDownload(r)} title="Download signed copy uploaded by the GP"><Paperclip className="w-3.5 h-3.5" /> Signed copy</Button>}</div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
      <p className="text-[11px] text-slate-500 mt-3">The official Work Order PDF is generated by GP-SMMS with the Government emblem, activity and work order details, QR verification ID, generation date and page number. The signed copy is the document uploaded at Work Order submission. ZIP download includes the official PDF of every selected Work Order.</p>
    </div>
  );
}

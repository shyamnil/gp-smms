import { useEffect, useState } from 'react';
import { api, fetchFile, fmtDate, fmtDateTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast, Alert, Button, Card, EmptyState, Field, PageHeader, Select, Spinner } from '../components/ui';
import { PieChart, Download, FileText, RefreshCw, ExternalLink, BadgeCheck, ShieldCheck } from 'lucide-react';

export default function ReportsPage() {
  const { user } = useAuth(); const toast = useToast();
  const isGp = user?.role === 'gp_admin';
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ gp_id: '', financial_year_id: '' });
  const [reportType, setReportType] = useState('action_plan');
  const [types, setTypes] = useState<any[]>([]);
  const [pubs, setPubs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/options').then((o) => {
      setOptions(o);
      const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0];
      setFilters({ gp_id: isGp ? String(user?.office?.gp_id || '') : String(o.gram_panchayats[0]?.id || ''), financial_year_id: String(fy?.id || '') });
    }).catch((e) => setError(e.message));
  }, []);
  const load = async (f = filters) => {
    if (!f.gp_id) return;
    setLoading(true); setError('');
    try { const q = new URLSearchParams(); if (f.gp_id) q.set('gp_id', f.gp_id); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); const d = await api.get(`/reports?${q.toString()}`); setPubs(d.publications || []); setTypes(d.report_types || []); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (filters.gp_id && filters.financial_year_id) load(); }, [filters]);

  const download = async () => {
    if (!filters.gp_id || !filters.financial_year_id) { toast.error('Select a Gram Panchayat and financial year.'); return; }
    setBusy(true);
    try { const name = await fetchFile(`/reports/${filters.gp_id}/${reportType}/download?financial_year_id=${filters.financial_year_id}&download=1`, { fallbackName: 'GP-SMMS-Report.pdf', open: true }); toast.success(`Report generated and logged: ${name}`); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Reports" subtitle="Generate any of the 11 official PDF reports with the Government emblem, GP details, financial year, page numbers, generation date, QR code and unique verification ID. Each download is recorded in the public report register." icon={<PieChart className="w-5 h-5" />} actions={<Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button>} />
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <div className="grid lg:grid-cols-[0.85fr_1.15fr] gap-5">
        <Card className="p-5">
          <h2 className="font-bold text-slate-900 flex items-center gap-2"><FileText className="w-4 h-4 text-gov-700" /> Generate a report</h2>
          <div className="space-y-3.5 mt-4">
            <Field label="Gram Panchayat" required><Select value={filters.gp_id} onChange={(e) => setFilters({ ...filters, gp_id: e.target.value })} disabled={isGp}>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
            <Field label="Financial year" required><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
            <Field label="Report type" required><Select value={reportType} onChange={(e) => setReportType(e.target.value)}>{(types.length ? types : [{ key: 'action_plan', title: 'Gram Panchayat Action Plan' }]).map((t: any) => <option key={t.key} value={t.key}>{t.title}</option>)}</Select></Field>
            <Button className="w-full !py-2.5" loading={busy} onClick={download}><Download className="w-4 h-4" /> Generate & download PDF</Button>
          </div>
          <div className="mt-5 rounded-xl bg-gov-50 border border-gov-100 p-4 text-[12px] text-gov-900 leading-relaxed"><div className="font-bold flex items-center gap-1.5 mb-1"><ShieldCheck className="w-4 h-4" /> Every report is verifiable</div>Each PDF carries a unique verification ID and a QR code that opens the public verification page. Generated reports are registered for public transparency. Use the Citizen Portal to test verification of any downloaded report.</div>
          <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900"><strong>Development / test environment:</strong> reports use sample data and are not official Government of West Bengal records.</div>
        </Card>
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between"><h2 className="font-bold text-slate-900 text-sm">Report register <span className="text-slate-400 font-normal">({pubs.length})</span></h2><span className="text-[11px] text-slate-500">Latest 300 reports</span></div>
          {loading ? <Spinner /> : pubs.length === 0 ? <EmptyState title="No reports generated yet" text="Choose a report type and click “Generate & download PDF”. It will be listed here with its verification ID." /> : (
            <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
              <thead><tr><th>Report</th><th>GP / FY</th><th>Verification ID</th><th>Published</th></tr></thead>
              <tbody>{pubs.map((p: any) => (
                <tr key={p.id}><td><div className="font-semibold text-[13px] text-slate-900">{p.title}</div><div className="text-[11px] text-slate-500">{p.report_type.replace(/_/g, ' ')}</div></td><td className="text-[12px]">{p.gp_name} GP<div className="text-[11px] text-slate-500">{p.block_name} Block · {p.fy_name}</div></td><td><div className="font-mono text-[11px] text-gov-800">{p.verification_id}</div><a href={`/verify/${p.verification_id}`} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-gov-800 hover:underline inline-flex items-center gap-1 mt-0.5"><BadgeCheck className="w-3 h-3" /> Verify <ExternalLink className="w-2.5 h-2.5" /></a></td><td className="text-[11px] text-slate-500 whitespace-nowrap">{fmtDate(p.published_at)}<div className="text-[10.5px] text-slate-400">{fmtDateTime(p.published_at)}</div></td></tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      </div>
      <Card className="p-5 mt-5">
        <h2 className="font-bold text-slate-900 text-sm mb-3">Available report types</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">{(types.length ? types : []).map((t: any) => <button key={t.key} onClick={() => setReportType(t.key)} className={`text-left rounded-xl border px-3.5 py-3 transition ${reportType === t.key ? 'border-gov-500 bg-gov-50 ring-1 ring-gov-500/20' : 'border-orange-200 hover:border-gov-300 hover:bg-orange-100/60'}`}><div className="text-[13px] font-semibold text-slate-800">{t.title}</div><div className="text-[10.5px] text-slate-400 font-mono mt-0.5">{t.key}</div></button>)}</div>
      </Card>
    </div>
  );
}

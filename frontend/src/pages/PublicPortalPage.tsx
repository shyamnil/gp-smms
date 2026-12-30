import { useEffect, useMemo, useState } from 'react';
import { api, money, shortMoney, fmtDate } from '../lib/api';
import { Alert, Card, EmptyState, Select, Spinner, StatusBadge } from '../components/ui';
import { Search, Download, FileText, MapPin, Users, IndianRupee, ClipboardList, CheckCircle2, ChevronRight, Landmark, Phone, Mail, Clock, Image as ImageIcon, Building2, RefreshCw } from 'lucide-react';

const TABS = [
  { key: 'action_plan', label: 'GP Action Plan' }, { key: 'activities', label: 'Approved Activities' }, { key: 'progress', label: 'Activity Progress' },
  { key: 'funds', label: 'Fund Information' }, { key: 'contact', label: 'GP Contact' }, { key: 'sansads', label: 'Sansad List & Members' },
  { key: 'financial', label: 'Financial Information' }, { key: 'work_orders', label: 'Work Orders' }, { key: 'inspections', label: 'Inspection Reports' },
  { key: 'supplementary', label: 'Supplementary Plans' }, { key: 'reports', label: 'Public Reports' },
];
const ENDPOINTS: Record<string, string> = { action_plan: 'action-plan', activities: 'activities', progress: 'progress', funds: 'funds', contact: 'contact', sansads: 'sansads', financial: 'financial', work_orders: 'work-orders', inspections: 'inspections', supplementary: 'supplementary', reports: 'reports' };

export default function PublicPortalPage() {
  const [meta, setMeta] = useState<any>(null);
  const [districtId, setDistrictId] = useState(0);
  const [blockId, setBlockId] = useState(0);
  const [gpId, setGpId] = useState(0);
  const [fyId, setFyId] = useState(0);
  const [tab, setTab] = useState('action_plan');
  const [data, setData] = useState<any>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportType, setReportType] = useState('action_plan');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.public('/public/meta').then((m) => {
      setMeta(m);
      const fy = m.financial_years.find((f: any) => f.is_active) || m.financial_years[0];
      setFyId(fy?.id || 0);
      const gp = m.gram_panchayats[0];
      if (gp) { setDistrictId(gp.district_id); setBlockId(gp.block_id); setGpId(gp.id); }
    }).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!gpId) return;
    let cancelled = false;
    const key = `${gpId}|${fyId}|${tab}`;
    setLoading(true); setError('');
    const q = fyId ? `?financial_year_id=${fyId}` : '';
    const fetchData = tab === 'contact' || tab === 'sansads' || tab === 'reports' ? `/public/gp/${gpId}/${ENDPOINTS[tab]}` : `/public/gp/${gpId}/${ENDPOINTS[tab]}${q}`;
    Promise.all([api.public(`/public/gp/${gpId}/summary${q}`), api.public(fetchData)])
      .then(([s, d]) => { if (cancelled) return; setSummary(s); setData(d); setLoadedKey(key); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [gpId, fyId, tab]);
  const dataKey = `${gpId}|${fyId}|${tab}`;

  const blocks = useMemo(() => meta?.blocks.filter((b: any) => b.district_id === districtId) || [], [meta, districtId]);
  const gps = useMemo(() => meta?.gram_panchayats.filter((g: any) => g.block_id === blockId) || [], [meta, blockId]);
  const subs = useMemo(() => meta?.subdivisions.filter((s: any) => s.id === summary?.gp?.subdivision_id) || [], [meta, summary]);

  const onDistrict = (v: number) => {
    setDistrictId(v);
    const b = meta.blocks.find((x: any) => x.district_id === v);
    setBlockId(b?.id || 0);
    const g = meta.gram_panchayats.find((x: any) => x.block_id === b?.id);
    setGpId(g?.id || 0);
  };
  const onBlock = (v: number) => {
    setBlockId(v);
    const g = meta.gram_panchayats.find((x: any) => x.block_id === v);
    setGpId(g?.id || 0);
  };
  const download = (type = reportType) => {
    if (!gpId) return;
    window.open(`/api/public/gp/${gpId}/reports/${type}/download?financial_year_id=${fyId}`, '_blank', 'noopener');
  };

  return (
    <div className="bg-orange-50 min-h-screen">
      <section className="hero-pattern text-white">
        <div className="max-w-7xl mx-auto px-4 py-9 sm:py-11">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-200"><Search className="w-4 h-4" /> Citizen Transparency Portal</div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-2">Your Gram Panchayat, in the open.</h1>
          <p className="text-gov-100/90 text-sm sm:text-base mt-2 max-w-3xl">Select your district, block and Gram Panchayat to see the action plan, approved works, photos, funds, work orders, inspections and downloadable reports. No login is required.</p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 -mt-7 relative z-10">
        <Card className="p-4 sm:p-5 shadow-lift">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 mb-3"><MapPin className="w-4 h-4 text-gov-700" /> Choose a location</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label><span className="label">District</span><Select value={districtId} onChange={(e) => onDistrict(Number(e.target.value))} disabled={!meta}>{meta?.districts.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></label>
            <label><span className="label">Block</span><Select value={blockId} onChange={(e) => onBlock(Number(e.target.value))} disabled={!meta}>{blocks.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></label>
            <label><span className="label">Gram Panchayat</span><Select value={gpId} onChange={(e) => setGpId(Number(e.target.value))} disabled={!meta}>{gps.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></label>
            <label><span className="label">Financial Year</span><Select value={fyId} onChange={(e) => setFyId(Number(e.target.value))} disabled={!meta}>{meta?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></label>
            <div className="flex items-end"><div className="w-full rounded-lg bg-gov-50 border border-gov-100 px-3 py-2 text-xs text-gov-900"><div className="font-semibold">{summary?.gp?.name || '—'} Gram Panchayat</div><div className="text-[11px] text-gov-700">{summary?.gp?.block_name} Block · {summary?.gp?.subdistrict || summary?.gp?.subdivision_name} · {summary?.gp?.district_name}</div></div></div>
          </div>
        </Card>
      </div>

      {error && <div className="max-w-7xl mx-auto px-4 mt-4"><Alert kind="error">{error}</Alert></div>}

      {summary && (
        <div className="max-w-7xl mx-auto px-4 mt-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <MiniStat icon={<ClipboardList className="w-4 h-4" />} label="Approved activities" value={summary.stats.approved_activities} />
            <MiniStat icon={<CheckCircle2 className="w-4 h-4" />} label="Completed works" value={summary.stats.completed_activities} />
            <MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Approved work value" value={shortMoney(summary.stats.approved_value)} />
            <MiniStat icon={<Landmark className="w-4 h-4" />} label="Population" value={Number(summary.stats.population).toLocaleString('en-IN')} />
          </div>
          <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-orange-100 border border-orange-200 rounded-xl px-4 py-3">
            <div className="text-xs text-slate-600 flex items-center gap-2"><FileText className="w-4 h-4 text-saffron-700 shrink-0" /><span><strong>Download official PDF report:</strong> choose a report and download it with a verification ID and QR code.</span></div>
            <div className="flex flex-wrap gap-2 items-center">
              <Select value={reportType} onChange={(e) => setReportType(e.target.value)} className="!w-auto min-w-[190px] !py-1.5 text-xs">{meta?.report_types.map((r: any) => <option key={r.key} value={r.key}>{r.title}</option>)}</Select>
              <button onClick={() => download()} className="inline-flex items-center gap-1.5 bg-gov-800 text-white text-xs font-semibold px-3 py-2 rounded-lg hover:bg-gov-700"><Download className="w-3.5 h-3.5" /> Download PDF</button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="bg-orange-100 border border-orange-200 rounded-xl overflow-hidden">
          <div className="flex flex-wrap gap-1 border-b border-orange-200 px-2">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => { setTab(t.key); setSearch(''); }} className={`px-3.5 py-3 text-[13px] font-semibold border-b-2 whitespace-nowrap transition ${tab === t.key ? 'border-gov-700 text-gov-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{t.label}</button>
            ))}
          </div>
          <div id="reports" className="p-4 sm:p-6 min-h-[340px]">
            {loading || loadedKey !== dataKey ? <Spinner label="Loading public records…" /> : error ? <Alert kind="error">{error}</Alert> : data ? <PortalContent tab={tab} data={data} fy={meta?.financial_years.find((f: any) => f.id === fyId)} fyId={fyId} download={download} meta={meta} setReportType={setReportType} reportType={reportType} search={search} setSearch={setSearch} gpId={gpId} /> : <EmptyState title="No data" />}
          </div>
        </div>
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <span><strong>Public data notice:</strong> Only approved, verified and published records are displayed. Personal mobile numbers, bank details and confidential documents are never shown.</span>
          <button onClick={() => { setLoading(true); setGpId((g) => g); setData(null); api.public(`/public/gp/${gpId}/${ENDPOINTS[tab]}${['contact', 'sansads', 'reports'].includes(tab) ? '' : `?financial_year_id=${fyId}`}`).then(setData).finally(() => setLoading(false)); }} className="inline-flex items-center gap-1 font-semibold text-gov-800 hover:text-gov-600 shrink-0"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ icon, label, value }: { icon: any; label: string; value: any }) {
  return <div className="card px-4 py-3 flex items-center gap-3"><div className="w-9 h-9 rounded-lg bg-gov-50 text-gov-800 flex items-center justify-center shrink-0">{icon}</div><div><div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 leading-tight">{label}</div><div className="text-lg font-bold text-slate-900 leading-tight mt-0.5">{value}</div></div></div>;
}

function THead({ cols }: { cols: string[] }) {
  return <thead><tr>{cols.map((c, i) => <th key={i} className={c.startsWith('>') ? 'text-right' : ''}>{c.replace(/^>/, '')}</th>)}</tr></thead>;
}

function PortalContent({ tab, data, fy, fyId, download, meta, reportType, setReportType, search, setSearch, gpId }: any) {
  const q = (search || '').toLowerCase();
  const filterRows = (rows: any[], keys: string[]) => (rows || []).filter((r) => !q || keys.some((k) => String(r[k] ?? '').toLowerCase().includes(q)));

  if (tab === 'action_plan' || tab === 'activities') {
    const rows = filterRows(data.data, ['activity_code', 'name', 'fund_name', 'sansad_name', 'scheme_category', 'status']);
    return (
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div><h2 className="text-lg font-bold text-slate-900">{tab === 'action_plan' ? 'Gram Panchayat Action Plan' : 'Approved Activities'}</h2><p className="text-xs text-slate-500 mt-0.5">{data.gp?.name} Gram Panchayat · {data.financial_year?.name || (tab === 'action_plan' ? 'All financial years' : '')}</p></div>
          <div className="flex gap-2"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search activity, fund, Sansad…" className="input pl-9 !py-1.5 text-xs w-full sm:w-64" /></div></div>
        </div>
        {rows.length === 0 ? <EmptyState title="No approved activities found" text="Try another financial year or Gram Panchayat." /> : (
          <div className="table-wrap">
            <table className="table-base">
              <THead cols={['Activity Code', 'Activity / Work', 'Sansad', 'Fund', 'Sector', '>Estimate', 'Status', 'Approved on']} />
              <tbody>{rows.map((r: any) => (
                <tr key={r.id}>
                  <td className="font-mono text-[11px] text-gov-800 whitespace-nowrap">{r.activity_code}</td>
                  <td className="max-w-sm"><div className="font-semibold text-slate-900 text-[13px] leading-snug">{r.name}</div>{r.location && <div className="text-[11px] text-slate-500 mt-0.5">{r.location}</div>}{r.description && <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">{r.description}</div>}</td>
                  <td className="text-[12px] whitespace-nowrap">{r.sansad_number ? `Sansad ${r.sansad_number}` : '—'}{r.sansad_name && <div className="text-[11px] text-slate-500 max-w-[150px] truncate" title={r.sansad_name}>{r.sansad_name}</div>}</td>
                  <td className="text-[12px]">{r.fund_name}</td>
                  <td className="text-[12px]">{r.scheme_category || '—'}</td>
                  <td className="text-right font-semibold whitespace-nowrap">{money(r.estimated_amount)}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="text-[12px] whitespace-nowrap">{fmtDate(r.approval_date)}</td>
                </tr>
              ))}</tbody>
              <tfoot><tr><td colSpan={5} className="text-right font-bold text-slate-700">Total approved value</td><td className="text-right font-bold text-gov-900">{money(rows.reduce((s: number, r: any) => s + Number(r.estimated_amount || 0), 0))}</td><td colSpan={2} /></tr></tfoot>
            </table>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => download(tab === 'activities' ? 'annual_plan' : 'action_plan')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 border border-gov-200 bg-gov-50 px-3 py-2 rounded-lg hover:bg-gov-100"><Download className="w-3.5 h-3.5" /> Download {tab === 'activities' ? 'Annual Plan' : 'Action Plan'} PDF</button><button onClick={() => download('sansad_wise')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 border border-orange-200 px-3 py-2 rounded-lg hover:bg-orange-200/80"><Download className="w-3.5 h-3.5" /> Sansad-wise PDF</button></div>
      </div>
    );
  }

  if (tab === 'progress') {
    const rows = filterRows(data.data, ['activity_code', 'name', 'status', 'work_order_number', 'fund_name']);
    return (
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4"><div><h2 className="text-lg font-bold text-slate-900">Activity Progress Status</h2><p className="text-xs text-slate-500 mt-0.5">Photographs appear here only after backend GPS/timestamp verification and publication by an authorised officer.</p></div><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search work or activity code…" className="input pl-9 !py-1.5 text-xs w-full sm:w-64" /></div></div>
        {rows.length === 0 ? <EmptyState title="No work has started yet" text="Progress records will appear once a Work Order is issued." /> : (
          <div className="space-y-4">{rows.map((a: any) => {
            const stages = ['Before', 'Ongoing', 'Completed'];
            return (
              <div key={a.id} className="rounded-xl border border-orange-200 overflow-hidden">
                <div className="bg-orange-200/80 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-orange-200">
                  <div><div className="font-semibold text-slate-900 text-sm">{a.name}</div><div className="text-[11px] text-slate-500 mt-0.5"><span className="font-mono text-gov-800">{a.activity_code}</span> · {a.fund_name} · WO {a.work_order_number || '—'} · {money(a.estimated_amount)}</div></div>
                  <StatusBadge status={a.status} />
                </div>
                <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-orange-100">
                  {stages.map((st) => {
                    const pr = (a.progress || []).find((p: any) => p.stage === st);
                    return (
                      <div key={st} className="p-4">
                        <div className="flex items-center justify-between"><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{st === 'Before' ? '1 · Before beginning' : st === 'Ongoing' ? '2 · Work ongoing' : '3 · Work completed'}</div>{pr ? <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-orange-700"><CheckCircle2 className="w-3.5 h-3.5" /> Verified & published</span> : <span className="text-[10.5px] text-slate-400">Awaiting publication</span>}</div>
                        {pr ? (
                          <div className="mt-3">
                            <div className="grid grid-cols-2 gap-1.5">{(pr.images || []).map((img: any) => <a key={img.id} href={img.url} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-orange-200 group"><img src={img.url} alt={`${a.name} – ${st}`} loading="lazy" className="w-full h-28 object-cover group-hover:scale-[1.03] transition" /></a>)}</div>
                            <div className="text-[11px] text-slate-500 mt-2 leading-relaxed"><div className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {Number(pr.verified_latitude).toFixed(5)}, {Number(pr.verified_longitude).toFixed(5)} · GPS ±{Number(pr.gps_accuracy || 0).toFixed(0)} m</div><div className="flex items-center gap-1 mt-0.5"><Clock className="w-3 h-3" /> Captured {fmtDate(pr.captured_at)} · {new Date(pr.captured_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div></div>
                          </div>
                        ) : <div className="mt-3 rounded-lg border border-dashed border-orange-200 bg-orange-200/80 h-28 flex flex-col items-center justify-center text-slate-400 text-xs gap-1"><ImageIcon className="w-5 h-5" />No published photograph</div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}</div>
        )}
        <div className="mt-4"><button onClick={() => download('activity_progress')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 border border-gov-200 bg-gov-50 px-3 py-2 rounded-lg hover:bg-gov-100"><Download className="w-3.5 h-3.5" /> Activity Progress Report PDF</button></div>
      </div>
    );
  }

  if (tab === 'contact') {
    const p = data.profile || {};
    return (
      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Gram Panchayat Contact Information</h2>
          <p className="text-xs text-slate-500 mt-0.5">Official GP office contact details. Personal mobile numbers of staff and Sansad members are not published.</p>
          <div className="grid sm:grid-cols-2 gap-4 mt-5">
            <InfoBox icon={<Building2 className="w-4 h-4" />} label="Gram Panchayat" value={data.gp.name} sub={`GP Code: ${data.gp.code}`} />
            <InfoBox icon={<MapPin className="w-4 h-4" />} label="Administrative location" value={`${data.gp.block_name} Block`} sub={`${data.gp.subdivision_name} Sub-Division · ${data.gp.district_name} District`} />
            <InfoBox icon={<Users className="w-4 h-4" />} label="Contact person" value={p.contact_person || 'Not provided'} />
            <InfoBox icon={<Phone className="w-4 h-4" />} label="Office contact" value={p.office_contact || 'Not provided'} />
            <InfoBox icon={<Phone className="w-4 h-4" />} label="Official mobile" value={p.mobile || 'Not provided'} />
            <InfoBox icon={<Mail className="w-4 h-4" />} label="Official email" value={p.email || 'Not provided'} />
          </div>
        </div>
        <div className="rounded-2xl bg-gov-50 border border-gov-100 p-5">
          <div className="font-semibold text-gov-900 flex items-center gap-2"><Clock className="w-4 h-4" /> Office hours</div>
          <p className="text-sm text-gov-800 mt-2">{data.office_hours}</p>
          <div className="border-t border-gov-100 mt-4 pt-4 text-xs text-gov-700 leading-relaxed">For scheme-related grievances, contact the Block Development Office or the Panchayats and Rural Development Department helpdesk at <strong>033-2335-3334</strong>.</div>
        </div>
      </div>
    );
  }

  if (tab === 'sansads') {
    return (
      <div>
        <h2 className="text-lg font-bold text-slate-900">Sansad List and Member Names</h2>
        <p className="text-xs text-slate-500 mt-0.5">{data.gp.name} Gram Panchayat · {data.data.length} Sansads · Names and designations only (no personal contact numbers).</p>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 mt-5">
          {data.data.map((s: any) => (
            <div key={s.id} className="rounded-xl border border-orange-200 overflow-hidden">
              <div className="bg-gov-50 px-4 py-3 border-b border-gov-100 flex items-center justify-between"><div><div className="font-semibold text-gov-900 text-sm">Sansad {s.number} · {s.name}</div><div className="text-[11px] text-gov-700">Population: {Number(s.population).toLocaleString('en-IN')}</div></div><span className="w-8 h-8 rounded-lg bg-gov-800 text-white text-xs font-bold flex items-center justify-center">{s.number}</span></div>
              <ul className="divide-y divide-orange-100">{s.members.length === 0 && <li className="px-4 py-3 text-xs text-slate-500">No members recorded.</li>}{s.members.map((m: any) => <li key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-2"><div><div className="text-[13px] font-semibold text-slate-800">{m.name}</div><div className="text-[11px] text-slate-500">{m.designation}{m.ward_no ? ` · Ward ${m.ward_no}` : ''}</div></div><Users className="w-4 h-4 text-slate-300" /></li>)}</ul>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'funds') {
    return (
      <div>
        <h2 className="text-lg font-bold text-slate-900">Fund Information</h2>
        <p className="text-xs text-slate-500 mt-0.5">{data.gp.name} Gram Panchayat · Budget, receipts, allocations and expenditure by fund.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4"><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Total budget" value={shortMoney(data.funds.reduce((s: number, f: any) => s + f.budget, 0))} /><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Funds received" value={shortMoney(data.funds.reduce((s: number, f: any) => s + f.receipts, 0))} /><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Total expenditure" value={shortMoney(data.funds.reduce((s: number, f: any) => s + f.expenditure, 0))} /><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Available balance" value={shortMoney(data.funds.reduce((s: number, f: any) => s + f.receipts + f.allocations - f.expenditure, 0))} /></div>
        <div className="grid lg:grid-cols-2 gap-5 mt-5">
          <div><h3 className="font-bold text-slate-900 text-sm mb-2">Fund-wise summary</h3><div className="table-wrap"><table className="table-base"><THead cols={['Fund', '>Budget', '>Receipts', '>Expenditure']} /><tbody>{data.funds.map((f: any) => <tr key={f.code}><td><div className="font-semibold text-[13px]">{f.fund}</div><div className="text-[11px] text-slate-500">{f.type}</div></td><td className="text-right whitespace-nowrap">{money(f.budget)}</td><td className="text-right whitespace-nowrap">{money(f.receipts)}</td><td className="text-right whitespace-nowrap">{money(f.expenditure)}</td></tr>)}</tbody></table></div></div>
          <div><h3 className="font-bold text-slate-900 text-sm mb-2">Budget entries (sanctions)</h3><div className="table-wrap"><table className="table-base"><THead cols={['Fund', 'Sanction No. / Date', '>Budget amount']} /><tbody>{data.budgets.map((b: any) => <tr key={b.id}><td className="text-[13px]">{b.fund_name}<div className="text-[11px] text-slate-500">{b.fy_name}</div></td><td className="text-[12px]"><div className="font-mono text-[11px]">{b.sanction_number}</div><div className="text-[11px] text-slate-500">{fmtDate(b.sanction_date)}</div></td><td className="text-right font-semibold whitespace-nowrap">{money(b.amount)}</td></tr>)}</tbody></table></div></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => download('fund_receipt')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 border border-gov-200 bg-gov-50 px-3 py-2 rounded-lg hover:bg-gov-100"><Download className="w-3.5 h-3.5" /> Fund Receipt Report PDF</button><button onClick={() => download('financial_statement')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 border border-orange-200 px-3 py-2 rounded-lg hover:bg-orange-200/80"><Download className="w-3.5 h-3.5" /> Financial Statement PDF</button></div>
      </div>
    );
  }

  if (tab === 'financial') {
    return (
      <div>
        <h2 className="text-lg font-bold text-slate-900">Financial Information</h2>
        <p className="text-xs text-slate-500 mt-0.5">Fund-wise receipts, allocations and expenditure, plus payments made against verified final bills.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4"><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Receipts" value={shortMoney(data.summary.receipts)} /><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Allocations" value={shortMoney(data.summary.allocations)} /><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Expenditure" value={shortMoney(data.summary.expenditure)} /><MiniStat icon={<IndianRupee className="w-4 h-4" />} label="Balance" value={shortMoney(data.summary.balance)} /></div>
        <div className="grid lg:grid-cols-2 gap-5 mt-5">
          <div><h3 className="font-bold text-slate-900 text-sm mb-2">Fund-wise financial position</h3><div className="table-wrap"><table className="table-base"><THead cols={['Fund', '>Receipts', '>Allocations', '>Expenditure', '>Balance']} /><tbody>{data.by_fund.map((f: any) => <tr key={f.fund}><td className="text-[13px] font-semibold">{f.fund}</td><td className="text-right whitespace-nowrap">{money(f.receipts)}</td><td className="text-right whitespace-nowrap">{money(f.allocations)}</td><td className="text-right whitespace-nowrap">{money(f.expenditure)}</td><td className="text-right whitespace-nowrap font-semibold text-gov-800">{money(f.balance)}</td></tr>)}</tbody></table></div></div>
          <div><h3 className="font-bold text-slate-900 text-sm mb-2">Payments made</h3><div className="table-wrap"><table className="table-base"><THead cols={['Work / Activity', 'Payment date', 'Reference', '>Amount']} /><tbody>{data.payments.length === 0 && <tr><td colSpan={4} className="text-center text-slate-500 py-6">No payments processed yet.</td></tr>}{data.payments.map((p: any) => <tr key={p.id}><td><div className="text-[13px] font-semibold">{p.activity_name}</div><div className="text-[11px] text-slate-500 font-mono">{p.activity_code} · {p.fund_name}</div></td><td className="text-[12px] whitespace-nowrap">{fmtDate(p.payment_date)}</td><td className="font-mono text-[11px]">{p.reference_number}</td><td className="text-right font-semibold whitespace-nowrap">{money(p.amount)}</td></tr>)}</tbody></table></div></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => download('financial_statement')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 border border-gov-200 bg-gov-50 px-3 py-2 rounded-lg hover:bg-gov-100"><Download className="w-3.5 h-3.5" /> Financial Statement PDF</button><button onClick={() => download('expenditure')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 border border-orange-200 px-3 py-2 rounded-lg hover:bg-orange-200/80"><Download className="w-3.5 h-3.5" /> Expenditure Report PDF</button></div>
      </div>
    );
  }

  if (tab === 'work_orders') {
    return (
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4"><div><h2 className="text-lg font-bold text-slate-900">Work Order Information</h2><p className="text-xs text-slate-500 mt-0.5">{data.gp.name} Gram Panchayat · {data.data.length} issued work orders · total value {money(data.total)}</p></div><button onClick={() => download('work_order')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 border border-gov-200 bg-gov-50 px-3 py-2 rounded-lg hover:bg-gov-100"><Download className="w-3.5 h-3.5" /> Work Order Report PDF</button></div>
        {data.data.length === 0 ? <EmptyState title="No Work Orders issued yet" /> : <div className="table-wrap"><table className="table-base"><THead cols={['Work Order No.', 'Date', 'Activity', 'Sector / Fund', 'Status', '>Amount']} /><tbody>{data.data.map((w: any) => <tr key={w.id}><td className="font-mono text-[11px] text-gov-800 whitespace-nowrap">{w.work_order_number}</td><td className="text-[12px] whitespace-nowrap">{fmtDate(w.work_order_date)}</td><td><div className="font-semibold text-[13px]">{w.activity_name}</div><div className="text-[11px] text-slate-500 font-mono">{w.activity_code}</div></td><td className="text-[12px]">{w.fund_name}<div className="text-[11px] text-slate-500">{w.fy_name}</div></td><td><StatusBadge status={w.activity_status} /></td><td className="text-right font-semibold whitespace-nowrap">{money(w.amount)}</td></tr>)}</tbody></table></div>}
      </div>
    );
  }

  if (tab === 'inspections') {
    return (
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4"><div><h2 className="text-lg font-bold text-slate-900">Inspection Reports</h2><p className="text-xs text-slate-500 mt-0.5">Only completed inspections that have been approved by the competent authority are published.</p></div><button onClick={() => download('inspection')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 border border-gov-200 bg-gov-50 px-3 py-2 rounded-lg hover:bg-gov-100"><Download className="w-3.5 h-3.5" /> Inspection Report PDF</button></div>
        {data.data.length === 0 ? <EmptyState title="No approved inspection reports yet" text="Approved inspection reports will be published here for public scrutiny." /> : <div className="space-y-4">{data.data.map((i: any, idx: number) => (
          <div key={idx} className="rounded-xl border border-orange-200 p-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2"><div><div className="text-[11px] font-mono text-gov-800">{i.request_number} · {i.activity_code}</div><div className="font-semibold text-slate-900 text-sm mt-1">{i.activity_name}</div><div className="text-[11px] text-slate-500 mt-0.5">{i.inspection_type} inspection · Inspected on {fmtDate(i.inspection_date)}</div></div><span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-full bg-orange-100 text-orange-800 border border-orange-300 shrink-0"><CheckCircle2 className="w-3.5 h-3.5" /> {i.result}</span></div>
            <div className="grid md:grid-cols-2 gap-3 mt-3 text-[13px]"><div className="bg-orange-200/80 rounded-lg p-3"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Observations</div><div className="text-slate-700 mt-1 leading-relaxed">{i.observations || '—'}</div></div><div className="bg-orange-200/80 rounded-lg p-3"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Recommendation</div><div className="text-slate-700 mt-1 leading-relaxed">{i.recommendation || '—'}{i.remarks ? <span className="block text-slate-500 mt-1">{i.remarks}</span> : null}</div></div></div>
          </div>
        ))}</div>}
      </div>
    );
  }

  if (tab === 'supplementary') {
    return (
      <div>
        <h2 className="text-lg font-bold text-slate-900">Approved Supplementary Plans</h2>
        <p className="text-xs text-slate-500 mt-0.5">Only supplementary plans that have received final District approval are published.</p>
        {data.data.length === 0 ? <EmptyState title="No approved supplementary plans" text="Approved supplementary plans for this Gram Panchayat will appear here." /> : <div className="space-y-5 mt-4">{data.data.map((p: any) => (
          <div key={p.id} className="rounded-xl border border-orange-200 overflow-hidden">
            <div className="bg-gov-50 px-4 py-3 border-b border-gov-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2"><div><div className="font-mono text-[11px] text-gov-700">{p.plan_number}</div><div className="font-semibold text-gov-950 text-sm mt-0.5">{p.title}</div></div><div className="text-left sm:text-right"><StatusBadge status={p.status} /><div className="text-[11px] text-slate-500 mt-1">Approved {fmtDate(p.approval_date)} · {p.fy_name}</div></div></div>
            <div className="table-wrap !border-0 !rounded-none"><table className="table-base"><THead cols={['Type', 'Activity', 'Fund', '>Amount']} /><tbody>{p.items.map((it: any, ix: number) => <tr key={ix}><td><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${it.item_type === 'Abandoned' ? 'bg-red-50 text-red-700' : 'bg-gov-50 text-gov-800'}`}>{it.item_type}</span></td><td><div className="font-semibold text-[13px]">{it.name || 'Abandoned activity'}</div><div className="text-[11px] text-slate-500 font-mono">{it.activity_code || ''} {it.remarks ? `· ${it.remarks}` : ''}</div></td><td className="text-[12px]">{it.fund_name || '—'}</td><td className="text-right font-semibold whitespace-nowrap">{money(it.amount)}</td></tr>)}</tbody></table></div>
            <div className="px-4 py-2.5 bg-orange-200/80 border-t border-orange-100 text-right text-sm font-bold text-gov-900">Total: {money(p.total)}</div>
          </div>
        ))}<button onClick={() => download('supplementary_plan')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gov-800 border border-gov-200 bg-gov-50 px-3 py-2 rounded-lg hover:bg-gov-100"><Download className="w-3.5 h-3.5" /> Supplementary Plan PDF</button></div>}
      </div>
    );
  }

  // Public reports tab
  return (
    <div>
      <h2 className="text-lg font-bold text-slate-900">Public Reports & Downloads</h2>
      <p className="text-xs text-slate-500 mt-0.5">Download official PDF reports with the Government emblem, GP name, financial year, page numbers, generation date, QR code and report verification ID.</p>
      <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-6 mt-5">
        <div className="rounded-2xl border border-gov-100 bg-gov-50/60 p-5">
          <div className="font-semibold text-gov-900 flex items-center gap-2"><FileText className="w-4 h-4" /> Generate a fresh PDF report</div>
          <div className="mt-4 space-y-3">
            <label><span className="label">Report type</span><Select value={reportType} onChange={(e) => setReportType(e.target.value)}>{meta?.report_types.map((r: any) => <option key={r.key} value={r.key}>{r.title}</option>)}</Select></label>
            <button onClick={() => download(reportType)} className="w-full inline-flex items-center justify-center gap-2 bg-gov-800 text-white text-sm font-semibold px-4 py-2.5 rounded-lg hover:bg-gov-700"><Download className="w-4 h-4" /> Download PDF</button>
            <p className="text-[11px] text-gov-700 leading-relaxed">Every download is recorded in the public report register with a unique verification ID. Scan the QR code on any report to verify it on this portal.</p>
          </div>
        </div>
        <div>
          <h3 className="font-bold text-slate-900 text-sm mb-2">Recently generated public reports</h3>
          <div className="table-wrap"><table className="table-base"><THead cols={['Report', 'Financial Year', 'Verification ID', 'Published']} /><tbody>{data.data.length === 0 && <tr><td colSpan={4} className="text-center text-slate-500 py-6">No reports generated yet. Use the panel to download the first report.</td></tr>}{data.data.map((r: any) => <tr key={r.id}><td><div className="font-semibold text-[13px]">{r.title}</div><div className="text-[11px] text-slate-500">{r.fy_name}</div></td><td className="text-[12px]">{r.fy_name || '—'}</td><td className="font-mono text-[11px] text-gov-800">{r.verification_id}</td><td className="text-[12px] whitespace-nowrap">{fmtDate(r.published_at)}</td></tr>)}</tbody></table></div>
        </div>
      </div>
    </div>
  );
}

function InfoBox({ icon, label, value, sub }: { icon: any; label: string; value: any; sub?: string }) {
  return <div className="rounded-xl border border-orange-200 p-4 flex gap-3"><div className="w-9 h-9 rounded-lg bg-gov-50 text-gov-800 flex items-center justify-center shrink-0">{icon}</div><div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className="text-sm font-semibold text-slate-900 mt-0.5 break-words">{value}</div>{sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}</div></div>;
}

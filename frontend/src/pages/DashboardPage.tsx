import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, money, shortMoney, fmtDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Card, PageHeader, Select, Spinner, StatusBadge, EmptyState, Alert, Button, NoticeBanner } from '../components/ui';
import { isInspector } from '../lib/roles';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import { ClipboardList, HardHat, CheckCircle2, IndianRupee, Wallet, Camera, ShieldCheck, Wrench, FileSignature, Hourglass, TrendingDown, CircleDollarSign, ArrowRight, RefreshCw, MapPin, Clock } from 'lucide-react';

const COLORS = ['#c2410c', '#ea580c', '#2563eb', '#d97706', '#7c3aed', '#d97706', '#64748b', '#be123c', '#0891b2', '#f59e0b'];

export default function DashboardPage() {
  const { user } = useAuth();
  if (isInspector(user?.role)) return <InspectorDashboard />;
  return <AdminDashboard />;
}

function InspectorDashboard() {
  const { user } = useAuth();
  const [dash, setDash] = useState<any>(null);
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = () => { setLoading(true); Promise.all([api.get('/mobile/dashboard'), api.get('/inspections')]).then(([d, l]) => { setDash(d); setList(l.data || []); }).catch((e) => setError(e.message)).finally(() => setLoading(false)); };
  useEffect(load, []);
  return (
    <div>
      <PageHeader title={`Inspection Dashboard`} subtitle={`${user?.office_name} · Assigned inspection work`} icon={<ShieldCheck className="w-5 h-5" />} actions={<Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-3.5 h-3.5" /> Refresh</Button>} />
      <NoticeBanner />
      {error && <Alert kind="error" className="mt-4">{error}</Alert>}
      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-4">
            {[['new', 'New assignments', 'amber'], ['accepted', 'Accepted', 'sky'], ['in_progress', 'In progress', 'indigo'], ['completed', 'Submitted', 'violet'], ['approved', 'Approved', 'emerald']].map(([k, label]) => (
              <div key={k} className="kpi-card"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className="text-2xl font-bold text-slate-900 mt-1">{dash?.[k] ?? 0}</div><div className="text-[11px] text-slate-400 mt-1">Inspection requests</div></div>
            ))}
          </div>
          <Alert kind="info" className="mt-4">Inspection work is done in the <strong>GP-SMMS Inspection</strong> Android app. Use this page to see your assigned requests. The app lets you accept a request, start the inspection with GPS, and submit the report offline or online.</Alert>
          <Card className="mt-4 overflow-hidden">
            <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between"><h2 className="font-bold text-slate-900">My assigned inspections</h2><Link to="/admin/inspections" className="text-xs font-semibold text-gov-800 hover:underline">Open inspection module →</Link></div>
            {list.length === 0 ? <EmptyState title="No inspection requests assigned" text="When an administrator assigns an inspection to you, it will appear here and in the mobile app." /> : (
              <div className="table-wrap !border-0 !rounded-none"><table className="table-base"><thead><tr><th>Request No.</th><th>Activity</th><th>GP / Block</th><th>Type</th><th>Due date</th><th>Status</th><th></th></tr></thead><tbody>{list.map((r: any) => (
                <tr key={r.id}><td className="font-mono text-[11px] text-gov-800 whitespace-nowrap">{r.request_number}</td><td><div className="font-semibold text-[13px] text-slate-900">{r.activity_name}</div><div className="text-[11px] text-slate-500 font-mono">{r.activity_code} · {shortMoney(r.estimated_amount)}</div></td><td className="text-[12px]">{r.gp_name}<div className="text-[11px] text-slate-500">{r.block_name} Block</div></td><td className="text-[12px] max-w-[170px]">{r.inspection_type}</td><td className="text-[12px] whitespace-nowrap">{fmtDate(r.due_date)}</td><td><StatusBadge status={r.status} /></td><td><Link to={`/admin/inspections?id=${r.id}`} className="text-xs font-semibold text-gov-800 hover:underline">View</Link></td></tr>
              ))}</tbody></table></div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function AdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [options, setOptions] = useState<any>(null);
  const [fyId, setFyId] = useState<number | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/options').then((o) => { setOptions(o); const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0]; setFyId(fy?.id || ''); }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (fyId === '') return;
    setLoading(true); setError('');
    api.get(`/dashboard${fyId ? `?financial_year_id=${fyId}` : ''}`).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [fyId]);

  const k = data?.kpis || {}; const charts = data?.charts || {};
  const kpis = [
    { label: 'Approved activities', value: k.total_approved_activities, icon: ClipboardList, tone: 'bg-gov-50 text-gov-800', sub: 'After plan approval' },
    { label: 'Work ongoing', value: k.total_ongoing_activities, icon: HardHat, tone: 'bg-indigo-50 text-indigo-700', sub: 'Work Order issued' },
    { label: 'Completed works', value: k.total_completed_activities, icon: CheckCircle2, tone: 'bg-amber-50 text-amber-700', sub: 'Physically completed' },
    { label: 'Funds received', value: shortMoney(k.fund_received), icon: IndianRupee, tone: 'bg-orange-100 text-orange-700', sub: 'Receipts in selected FY' },
    { label: 'Total expenditure', value: shortMoney(k.total_expenditure), icon: TrendingDown, tone: 'bg-orange-50 text-orange-700', sub: 'Payments & expenses' },
    { label: 'Remaining balance', value: shortMoney(k.remaining_balance), icon: Wallet, tone: 'bg-sky-50 text-sky-700', sub: 'Receipts + allocations − expenditure' },
    { label: 'Geo-tagging pending', value: k.geo_tagging_pending, icon: Camera, tone: 'bg-amber-50 text-amber-700', sub: 'Ongoing works needing photos' },
    { label: 'Inspection pending', value: k.inspection_pending, icon: ShieldCheck, tone: 'bg-orange-50 text-orange-700', sub: 'Open inspection requests' },
    { label: 'Technical approval pending', value: k.technical_approval_pending, icon: Wrench, tone: 'bg-cyan-50 text-cyan-700', sub: 'Plan Approved activities' },
    { label: 'Administrative approval pending', value: k.administrative_approval_pending, icon: FileSignature, tone: 'bg-violet-50 text-violet-700', sub: 'Technical Approved / WO pending' },
    { label: 'Payment pending', value: k.payment_pending, icon: CircleDollarSign, tone: 'bg-rose-50 text-rose-700', sub: 'Final bills awaiting payment' },
    { label: 'Plan approval pending', value: k.plan_pending, icon: Hourglass, tone: 'bg-orange-100 text-slate-700', sub: 'Plan Pending activities' },
  ];

  return (
    <div>
      <PageHeader title={`Welcome, ${user?.name?.split(' ').slice(-2).join(' ') || 'Officer'}`} subtitle={`${data?.scope?.label || user?.office_name} · Management dashboard for planning, implementation, inspection and finance`} icon={<ClipboardList className="w-5 h-5" />}
        actions={<div className="flex items-center gap-2"><span className="text-xs font-semibold text-slate-500">Financial year</span><Select value={fyId} onChange={(e) => setFyId(Number(e.target.value) || '')} className="!w-auto">{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select><Button size="sm" variant="outline" onClick={() => { if (fyId !== '') { setLoading(true); api.get(`/dashboard?financial_year_id=${fyId}`).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false)); } }}><RefreshCw className="w-3.5 h-3.5" /></Button></div>} />
      <NoticeBanner />
      {error && <Alert kind="error" className="mt-4">{error}</Alert>}
      {loading && !data ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6 gap-3 mt-4">
            {kpis.map((c) => (
              <div key={c.label} className="kpi-card">
                <div className="flex items-start justify-between gap-2"><div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${c.tone}`}><c.icon className="w-4.5 h-4.5" /></div></div>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-3 leading-none break-words">{c.value ?? '—'}</div>
                <div className="text-[11.5px] font-semibold text-slate-700 mt-2 leading-tight">{c.label}</div>
                <div className="text-[10.5px] text-slate-400 mt-0.5 leading-tight">{c.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid xl:grid-cols-3 gap-4 mt-5">
            <Card className="p-4 xl:col-span-2">
              <div className="flex items-center justify-between mb-2"><h2 className="font-bold text-slate-900 text-sm">Receipts vs expenditure by financial year</h2><span className="text-[11px] text-slate-400">₹ in lakhs</span></div>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(charts.fy_expenditure || []).map((r: any) => ({ ...r, receipts_l: +(r.receipts / 100000).toFixed(2), expenditure_l: +(r.expenditure / 100000).toFixed(2) }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: any, n: any) => [`₹${v} Lakh`, n === 'receipts_l' ? 'Receipts' : 'Expenditure']} contentStyle={{ borderRadius: 10, fontSize: 12, borderColor: '#e2e8f0' }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => (v === 'receipts_l' ? 'Receipts' : 'Expenditure')} />
                    <Bar dataKey="receipts_l" fill="#c2410c" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    <Bar dataKey="expenditure_l" fill="#ea580c" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="p-4">
              <h2 className="font-bold text-slate-900 text-sm mb-2">Activity status distribution</h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={charts.activity_progress || []} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={2} stroke="#fff" strokeWidth={2}>
                      {(charts.activity_progress || []).map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12, borderColor: '#e2e8f0' }} />
                    <Legend wrapperStyle={{ fontSize: 10.5 }} iconSize={8} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid xl:grid-cols-2 gap-4 mt-4">
            <Card className="p-4">
              <h2 className="font-bold text-slate-900 text-sm mb-2">Fund received vs expenditure</h2>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(charts.fund_vs_expenditure || []).map((r: any) => ({ ...r, short: r.name.replace('15th Finance Commission Grant', '15th FC').replace('State Finance Commission Grant', 'SFC').replace('Pradhan Mantri Gram Sadak Yojana', 'PMGSY'), received_l: +(r.received / 100000).toFixed(2), expenditure_l: +(r.expenditure / 100000).toFixed(2) }))} layout="vertical" margin={{ top: 4, right: 14, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="short" width={56} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: any, n: any) => [`₹${v} Lakh`, n === 'received_l' ? 'Received' : 'Expenditure']} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                    <Bar dataKey="received_l" fill="#ea580c" radius={[0, 5, 5, 0]} maxBarSize={16} />
                    <Bar dataKey="expenditure_l" fill="#f59e0b" radius={[0, 5, 5, 0]} maxBarSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="p-4">
              <h2 className="font-bold text-slate-900 text-sm mb-2">Block performance — approved vs completed works</h2>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.block_performance || []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="approved" name="Approved" fill="#c2410c" radius={[5, 5, 0, 0]} maxBarSize={34} />
                    <Bar dataKey="completed" name="Completed" fill="#d97706" radius={[5, 5, 0, 0]} maxBarSize={34} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid xl:grid-cols-[1.5fr_1fr] gap-4 mt-4">
            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between"><h2 className="font-bold text-slate-900 text-sm">Recently updated activities</h2><Link to="/admin/activities" className="text-xs font-semibold text-gov-800 hover:underline inline-flex items-center gap-1">View all <ArrowRight className="w-3.5 h-3.5" /></Link></div>
              <div className="table-wrap !border-0 !rounded-none"><table className="table-base"><thead><tr><th>Activity</th><th>Gram Panchayat</th><th className="text-right">Estimate</th><th>Status</th><th>Updated</th></tr></thead><tbody>
                {(data?.recent_activities || []).map((a: any) => <tr key={a.id}><td><div className="font-semibold text-[13px] text-slate-900 leading-snug">{a.name}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{a.activity_code}</div></td><td className="text-[12px]">{a.gp_name}<div className="text-[11px] text-slate-500">{a.fy_name}</div></td><td className="text-right text-[13px] font-semibold whitespace-nowrap">{shortMoney(a.estimated_amount)}</td><td><StatusBadge status={a.status} /></td><td className="text-[11px] text-slate-500 whitespace-nowrap">{fmtDate(a.updated_at)}</td></tr>)}
              </tbody></table></div>
            </Card>
            <div className="space-y-4">
              <Card className="p-4">
                <h2 className="font-bold text-slate-900 text-sm mb-3">Geo-tagging coverage</h2>
                <div className="grid grid-cols-3 gap-2">{(charts.geotagging?.stages || []).map((s: any, i: number) => (
                  <div key={s.name} className={`rounded-xl p-3 border ${i === 0 ? 'bg-amber-50 border-amber-200' : i === 1 ? 'bg-sky-50 border-sky-200' : 'bg-orange-100 border-orange-300'}`}><div className="text-[11px] font-semibold text-slate-600">{s.name}</div><div className="text-2xl font-bold text-slate-900 mt-1">{s.value}</div><div className="text-[10.5px] text-slate-500">of {charts.geotagging?.total || 0} works</div></div>
                ))}</div>
                <div className="mt-3 flex items-center justify-between text-xs"><span className="text-slate-600">Fully completed (all stages)</span><span className="font-bold text-gov-900">{charts.geotagging?.fully_completed || 0}</span></div>
                <div className="mt-1.5 h-2 bg-orange-100 rounded-full overflow-hidden"><div className="h-full bg-gov-700 rounded-full" style={{ width: `${charts.geotagging?.total ? Math.round(((charts.geotagging?.fully_completed || 0) / charts.geotagging.total) * 100) : 0}%` }} /></div>
              </Card>
              <Card className="p-4">
                <h2 className="font-bold text-slate-900 text-sm mb-3">Quick actions</h2>
                <div className="grid grid-cols-2 gap-2">
                  {[['Add activity', '/admin/activities'], ['Approve plans', '/admin/approved-plans'], ['Technical approval', '/admin/technical'], ['Work orders', '/admin/administrative'], ['Inspections', '/admin/inspections'], ['Final bill & payment', '/admin/finance']].map(([label, to]) => <Link key={to + label} to={to} className="rounded-lg border border-orange-200 px-3 py-2 text-[12px] font-semibold text-slate-700 hover:border-gov-300 hover:bg-gov-50 hover:text-gov-900 transition">{label}</Link>)}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, shortMoney, fmtDate } from '../lib/api';
import { ArrowRight, Landmark, MapPin, ClipboardList, HardHat, ShieldCheck, Search, Camera, IndianRupee, CheckCircle2, FileText, ExternalLink, Users, Droplets, Route, Lightbulb, GraduationCap, HeartPulse, Sprout, Building2, Home, Waves, LayoutGrid, ChevronRight } from 'lucide-react';

const catIcons: Record<string, any> = { 'Roads & Bridges': Route, 'Drinking Water': Droplets, 'Sanitation': Waves, 'Drainage': Waves, 'Street Lighting': Lightbulb, 'Education': GraduationCap, 'Health': HeartPulse, 'Irrigation': Sprout, 'Community Infrastructure': Building2, 'Social Welfare': Users, 'Housing': Home };

export default function HomePage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api.public('/public/home').then(setData).catch((e) => setError(e.message)); }, []);
  useEffect(() => { document.title = 'GP-SMMS · Government of West Bengal'; }, []);

  if (error) return <div className="max-w-3xl mx-auto px-4 py-20 text-center"><div className="text-red-700 font-semibold">Could not load the home page: {error}</div></div>;
  if (!data) return <div className="max-w-7xl mx-auto px-4 py-12 animate-pulse"><div className="h-[420px] rounded-3xl bg-gov-100" /><div className="grid grid-cols-2 md:grid-cols-6 gap-3 mt-6">{[...Array(6)].map((_, i) => <div key={i} className="h-24 rounded-xl bg-orange-100" />)}</div></div>;

  const { leaders, stats, schemes, recent_works, notices } = data;
  const cm = leaders.chief_minister; const pm = leaders.panchayat_minister;

  return (
    <div>
      {/* Hero */}
      <section className="hero-pattern text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
        <div className="max-w-7xl mx-auto px-4 pt-10 pb-14 lg:pt-14 lg:pb-20 grid lg:grid-cols-[1.15fr_0.85fr] gap-10 items-center relative">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-[11px] sm:text-xs font-semibold tracking-wide text-amber-100">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Government of West Bengal · Panchayats and Rural Development Department
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[52px] font-bold leading-[1.08] mt-5 tracking-tight">
              Gram Panchayat<br /><span className="text-amber-300">Scheme Management</span> System
            </h1>
            <p className="text-gov-100/90 text-sm sm:text-base lg:text-lg leading-relaxed mt-5 max-w-2xl">
              One digital platform for Gram Panchayat planning, budget management, approvals, geo-tagged physical progress, scheme inspection and financial transparency — built for the people of West Bengal.
            </p>
            <div className="flex flex-wrap gap-3 mt-7">
              <Link to="/portal" className="inline-flex items-center gap-2 bg-amber-400 text-gov-950 font-bold px-5 py-3 rounded-xl hover:bg-amber-300 transition shadow-lg shadow-black/10 text-sm sm:text-base">Explore Citizen Portal <ArrowRight className="w-4 h-4" /></Link>
              <Link to="/login" className="inline-flex items-center gap-2 bg-white/10 border border-white/25 text-white font-semibold px-5 py-3 rounded-xl hover:bg-white/20 transition text-sm sm:text-base"><ShieldCheck className="w-4 h-4" />Officer and Official Login</Link>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-7 text-[11px] sm:text-xs text-gov-100/80">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-amber-300" />No login needed for citizens</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-amber-300" />Geo-tagged progress</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-amber-300" />Verifiable PDF reports</span>
            </div>
          </div>

          {/* Leadership cards */}
          <div className="relative">
            <div className="text-[11px] uppercase tracking-[0.18em] text-amber-200/90 font-semibold mb-3 flex items-center gap-2"><Landmark className="w-4 h-4" /> Our Leadership</div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <LeaderCard person={cm} accent="amber" />
              <LeaderCard person={pm} accent="green" />
            </div>
            <div className="mt-3 bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-[11px] text-gov-100/85 leading-relaxed">
              <strong className="text-white">Shri Santanu Pramanik</strong> · Minister of State, Panchayats and Rural Development
            </div>
          </div>
        </div>
      </section>

      {/* Stats band */}
      <section className="bg-orange-100 border-b border-orange-200 relative z-10">
        <div className="max-w-7xl mx-auto px-4 -mt-7 sm:-mt-9 relative z-10">
          <div className="card shadow-lift grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-x divide-y xl:divide-y-0 divide-orange-100 overflow-hidden">
            <Stat icon={<Landmark className="w-5 h-5" />} label="Gram Panchayats" value={stats.gram_panchayats} sub={`${stats.blocks} blocks · ${stats.districts} districts`} />
            <Stat icon={<ClipboardList className="w-5 h-5" />} label="Approved Activities" value={stats.approved_activities} sub="In the current plan" />
            <Stat icon={<CheckCircle2 className="w-5 h-5" />} label="Completed Works" value={stats.completed_activities} sub="Physically completed" />
            <Stat icon={<IndianRupee className="w-5 h-5" />} label="Approved Work Value" value={shortMoney(stats.approved_value)} sub="Across all GPs" />
            <Stat icon={<Building2 className="w-5 h-5" />} label="Funds Received" value={shortMoney(stats.funds_received)} sub="All financial years" />
            <Stat icon={<Camera className="w-5 h-5" />} label="Published Photographs" value={stats.published_photographs} sub="Geo-tagged & verified" />
          </div>
        </div>
      </section>

      {/* Schemes */}
      <section className="max-w-7xl mx-auto px-4 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
          <div>
            <div className="text-xs uppercase tracking-[0.18em] text-saffron-700 font-bold">Sector-wise portfolio</div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Schemes and works, in the open</h2>
            <p className="text-sm text-slate-500 mt-2 max-w-2xl">Approved activities across Gram Panchayats, grouped by sector. Select your Gram Panchayat in the Citizen Portal to see every work, fund and inspection.</p>
          </div>
          <Link to="/portal" className="inline-flex items-center gap-1.5 text-sm font-semibold text-gov-800 hover:text-gov-600">View all works <ArrowRight className="w-4 h-4" /></Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {schemes.map((s: any) => {
            const Icon = catIcons[s.name] || LayoutGrid;
            return (
              <div key={s.name} className="card p-5 hover:shadow-lift hover:-translate-y-0.5 transition group">
                <div className="flex items-start justify-between">
                  <div className="w-11 h-11 rounded-xl bg-gov-50 text-gov-800 flex items-center justify-center group-hover:bg-gov-800 group-hover:text-white transition"><Icon className="w-5 h-5" /></div>
                  <span className="text-[11px] font-semibold text-slate-500 bg-orange-100 rounded-full px-2.5 py-1">{s.activities} works</span>
                </div>
                <div className="font-bold text-slate-900 mt-4 text-[15px] leading-snug">{s.name}</div>
                <div className="text-sm text-slate-500 mt-1">{shortMoney(s.value)} approved</div>
                <div className="h-1.5 bg-orange-100 rounded-full mt-4 overflow-hidden"><div className="h-full bg-gradient-to-r from-gov-600 to-amber-400 rounded-full" style={{ width: `${Math.min(100, Math.max(18, (Number(s.value) / Number(stats.approved_value || 1)) * 100 * 3))}%` }} /></div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent works + notices */}
      <section className="bg-orange-100 border-y border-orange-200">
        <div className="max-w-7xl mx-auto px-4 py-14 grid lg:grid-cols-[1.6fr_0.9fr] gap-8">
          <div>
            <div className="flex items-end justify-between gap-3 mb-4">
              <div><div className="text-xs uppercase tracking-[0.18em] text-saffron-700 font-bold">Live from the Gram Panchayats</div><h2 className="text-2xl font-bold text-slate-900 mt-1">Recently approved works</h2></div>
              <Link to="/portal" className="text-sm font-semibold text-gov-800 hover:text-gov-600 inline-flex items-center gap-1 shrink-0">Citizen Portal <ChevronRight className="w-4 h-4" /></Link>
            </div>
            <div className="table-wrap">
              <table className="table-base">
                <thead><tr><th>Activity</th><th>Gram Panchayat</th><th>Sector</th><th className="text-right">Estimate</th><th>Status</th></tr></thead>
                <tbody>
                  {recent_works.map((w: any) => (
                    <tr key={w.id}>
                      <td><div className="font-semibold text-slate-900 text-[13px] leading-snug">{w.name}</div><div className="text-[11px] text-slate-500 mt-0.5 font-mono">{w.activity_code} · {w.fy_name}</div></td>
                      <td className="text-[13px]">{w.gp_name}<div className="text-[11px] text-slate-500">{w.block_name} Block</div></td>
                      <td className="text-[13px]">{w.scheme_category || '—'}</td>
                      <td className="text-right font-semibold text-[13px] whitespace-nowrap">{shortMoney(w.estimated_amount)}</td>
                      <td><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gov-50 text-gov-800 border border-gov-200">{w.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="space-y-4">
            <div className="card overflow-hidden">
              <div className="bg-gov-800 text-white px-4 py-3 flex items-center gap-2"><FileText className="w-4 h-4 text-amber-300" /><span className="font-semibold text-sm">Public notices & reports</span></div>
              <div className="divide-y divide-orange-100">
                {notices.length === 0 && <div className="p-4 text-sm text-slate-500">No public reports published yet.</div>}
                {notices.map((n: any) => (
                  <div key={n.verification_id} className="p-3.5 flex gap-3 items-start">
                    <div className="w-9 h-9 rounded-lg bg-amber-50 text-saffron-700 flex items-center justify-center shrink-0"><FileText className="w-4 h-4" /></div>
                    <div className="min-w-0"><div className="text-[13px] font-semibold text-slate-800 leading-snug">{n.title}</div><div className="text-[11px] text-slate-500 mt-0.5">Published {fmtDate(n.published_at)} · ID {n.verification_id}</div></div>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 bg-orange-100/60 border-t border-orange-100"><Link to="/portal" className="text-sm font-semibold text-gov-800 hover:text-gov-600 inline-flex items-center gap-1">Search public reports <ArrowRight className="w-4 h-4" /></Link></div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-5">
              <div className="flex items-center gap-2 text-saffron-800 font-bold"><Search className="w-4 h-4" /> Know what happens near you</div>
              <p className="text-sm text-amber-950/80 mt-2 leading-relaxed">Choose your district, block and Gram Panchayat. See the action plan, approved works, photos, payments, inspection reports and downloadable PDFs — without any login.</p>
              <Link to="/portal" className="mt-4 inline-flex items-center gap-1.5 bg-gov-800 text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-gov-700">Open Citizen Portal <ArrowRight className="w-4 h-4" /></Link>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="max-w-7xl mx-auto px-4 py-14">
        <div className="text-center max-w-3xl mx-auto mb-9">
          <div className="text-xs uppercase tracking-[0.18em] text-saffron-700 font-bold">From plan to payment</div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">A transparent, stage-locked workflow</h2>
          <p className="text-sm text-slate-500 mt-2">No stage can be skipped. Every status change records the user, time, remarks and supporting document.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { n: '01', t: 'Plan', d: 'Gram Panchayat prepares the annual action plan, budget and Sansad-wise activities. Pending plans are approved in bulk with a common order.', icon: ClipboardList },
            { n: '02', t: 'Approve & tender', d: 'Technical estimate and NIT are approved, then the Work Order is submitted with a signed copy. The activity moves to Work Ongoing.', icon: FileText },
            { n: '03', t: 'Build & geo-tag', d: 'Field staff capture three camera-only stages — before, ongoing and completed — in GP-SMMS GeoTrack. The backend checks GPS, time and duplicates.', icon: Camera },
            { n: '04', t: 'Inspect & pay', d: 'Inspection is assigned by value threshold. Authorised officers inspect using GP-SMMS Inspection. Payment follows the verified final bill.', icon: ShieldCheck },
          ].map((s) => (
            <div key={s.n} className="card p-5 relative overflow-hidden">
              <div className="absolute -right-1 -top-3 font-display font-bold text-[64px] leading-none text-gov-50 select-none">{s.n}</div>
              <div className="relative w-10 h-10 rounded-xl bg-gov-800 text-amber-300 flex items-center justify-center"><s.icon className="w-5 h-5" /></div>
              <div className="relative font-bold text-slate-900 mt-4">{s.t}</div>
              <p className="relative text-[13px] text-slate-600 mt-1.5 leading-relaxed">{s.d}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 grid lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-gov-900 text-white p-6 lg:col-span-2 relative overflow-hidden">
            <div className="absolute right-0 top-0 w-56 h-56 rounded-full bg-amber-400/10 blur-2xl" />
            <div className="text-xs uppercase tracking-[0.18em] text-amber-300 font-bold">Three applications. One secure backend.</div>
            <h3 className="text-2xl font-bold mt-2">Built for the office, the field and the citizen.</h3>
            <div className="grid sm:grid-cols-3 gap-4 mt-5 text-sm">
              <div className="bg-white/5 border border-white/10 rounded-xl p-4"><Landmark className="w-5 h-5 text-amber-300 mb-2" /><div className="font-semibold">Web Portal</div><p className="text-xs text-gov-100/80 mt-1 leading-relaxed">Role-based planning, approvals, finance, reports and public transparency.</p></div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-4"><Camera className="w-5 h-5 text-amber-300 mb-2" /><div className="font-semibold">GP-SMMS GeoTrack</div><p className="text-xs text-gov-100/80 mt-1 leading-relaxed">Android app for offline three-stage geo-tagged photo capture and sync.</p></div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-4"><ShieldCheck className="w-5 h-5 text-amber-300 mb-2" /><div className="font-semibold">GP-SMMS Inspection</div><p className="text-xs text-gov-100/80 mt-1 leading-relaxed">Android app for assigned officers: accept, navigate, inspect and submit.</p></div>
            </div>
          </div>
          <div className="card p-6 flex flex-col">
            <div className="text-xs uppercase tracking-[0.18em] text-saffron-700 font-bold">Officer access</div>
            <h3 className="text-xl font-bold text-slate-900 mt-1">Seven roles. One hierarchy.</h3>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed">Super Admin, State Admin, District Admin, Sub-Division Admin, Block Admin, GP Admin and Inspection User — each with a menu and jurisdiction limited to their office.</p>
            <Link to="/login" className="mt-auto pt-4 inline-flex items-center gap-1.5 text-gov-800 font-semibold text-sm hover:text-gov-600">Sign in to the administrative portal <ArrowRight className="w-4 h-4" /></Link>
          </div>
        </div>
      </section>

      {/* Leadership details */}
      <section className="bg-orange-100 border-t border-orange-200">
        <div className="max-w-7xl mx-auto px-4 py-12">
          <div className="grid lg:grid-cols-[0.8fr_1.2fr] gap-8 items-center">
            <div>
              <div className="text-xs uppercase tracking-[0.18em] text-saffron-700 font-bold">People's leadership</div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Hon'ble Chief Minister & Hon'ble Panchayat Minister</h2>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">The Department of Panchayats and Rural Development implements rural development and Panchayat programmes across West Bengal's three-tier Panchayat system. GP-SMMS supports this mission with transparent, accountable and citizen-first digital governance.</p>
              <p className="text-[11px] text-slate-400 mt-4 leading-relaxed">{leaders.source_note}</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              {[cm, pm].map((p: any) => (
                <div key={p.name} className="rounded-2xl border border-orange-200 overflow-hidden bg-orange-100/60">
                  <div className="flex gap-4 p-4">
                    <img src={p.photo} alt={p.name} className="w-24 h-28 sm:w-28 sm:h-32 object-cover object-top rounded-xl ring-2 ring-white shadow-md shrink-0" />
                    <div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wide text-saffron-700">Government of West Bengal</div><div className="font-display font-bold text-slate-900 text-lg leading-tight mt-1">{p.name}</div><div className="text-[12px] text-slate-600 mt-1 leading-snug">{p.title}</div><div className="text-[11px] text-slate-500 mt-2">In office since {p.in_office_since}</div><a href={p.profile_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-gov-800 mt-2 hover:underline">Official profile <ExternalLink className="w-3 h-3" /></a></div>
                  </div>
                  <div className="px-4 py-2 border-t border-orange-200 bg-orange-100 text-[10px] text-slate-400">Photo: {p.photo_credit}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function LeaderCard({ person, accent }: { person: any; accent: 'amber' | 'green' }) {
  return (
    <div className="rounded-2xl bg-white/[0.07] border border-white/15 backdrop-blur-sm p-2.5 sm:p-3 shadow-xl shadow-black/10">
      <div className={`rounded-xl overflow-hidden bg-gradient-to-b ${accent === 'amber' ? 'from-amber-100 to-amber-50' : 'from-gov-100 to-white'} ring-1 ring-white/20`}>
        <img src={person.photo} alt={person.name} className="w-full h-44 sm:h-56 object-cover object-top" />
      </div>
      <div className="pt-3 px-1 pb-1">
        <div className={`text-[10px] font-bold uppercase tracking-[0.14em] ${accent === 'amber' ? 'text-amber-300' : 'text-orange-200'}`}>{accent === 'amber' ? "Hon'ble Chief Minister" : 'Hon\'ble Minister-in-Charge'}</div>
        <div className="font-display font-bold text-white text-[15px] sm:text-lg leading-tight mt-1">{person.name}</div>
        <div className="text-[11px] text-gov-100/80 mt-1 leading-snug">{accent === 'amber' ? 'Government of West Bengal' : 'Panchayats and Rural Development Department'}</div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, sub }: { icon: any; label: string; value: any; sub?: string }) {
  return (
    <div className="p-4 sm:p-5 flex items-start gap-3">
      <div className="w-10 h-10 rounded-xl bg-gov-50 text-gov-800 flex items-center justify-center shrink-0">{icon}</div>
      <div className="min-w-0"><div className="text-[11px] sm:text-xs font-semibold uppercase tracking-wide text-slate-500 leading-tight">{label}</div><div className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 leading-none">{value}</div>{sub && <div className="text-[11px] text-slate-400 mt-1.5 leading-tight">{sub}</div>}</div>
    </div>
  );
}

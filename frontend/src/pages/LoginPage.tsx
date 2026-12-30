import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Field, Input } from '../components/ui';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck, User, Users, CheckCircle2, ArrowRight } from 'lucide-react';

const DEMO = [
  { role: 'Super Admin', email: 'superadmin@wb.gov.in', desc: 'All permissions, all jurisdictions' },
  { role: 'State Admin', email: 'state@wb.gov.in', desc: 'Inspection thresholds, funds, state monitoring' },
  { role: 'District Admin', email: 'district.pur@wb.gov.in', desc: 'Purba Medinipur district' },
  { role: 'Sub-Division Admin', email: 'sd.tamluk@wb.gov.in', desc: 'Tamluk Sub-Division' },
  { role: 'Block Admin', email: 'block.tamluk@wb.gov.in', desc: 'Tamluk Block' },
  { role: 'GP Admin', email: 'gp.srirampur@wb.gov.in', desc: 'Srirampur Gram Panchayat' },
  { role: 'Inspection User', email: 'inspector.sd.tamluk@wb.gov.in', desc: 'Assigned inspections — Tamluk Sub-Division' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loginId, setLoginId] = useState('gp.srirampur@wb.gov.in');
  const [password, setPassword] = useState('Wb@123456');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e?: FormEvent) => {
    e?.preventDefault(); setBusy(true); setError('');
    try { await login(loginId.trim(), password); navigate('/admin', { replace: true }); }
    catch (err: any) { setError(err.message || 'Sign-in failed.'); }
    finally { setBusy(false); }
  };
  const useAccount = (email: string) => { setLoginId(email); setPassword('Wb@123456'); setError(''); };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_0.95fr] bg-orange-50">
      <div className="hero-pattern text-white p-6 sm:p-10 lg:p-14 flex flex-col relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
        <div className="relative flex items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-orange-50 hover:text-white"><ArrowLeft className="w-4 h-4" /> Back to home</Link>
          <img src="/images/wb-emblem.png" alt="Government of West Bengal emblem" className="h-16 w-auto object-contain brightness-0 invert opacity-90" />
        </div>
        <div className="relative my-auto py-10 max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-amber-100"><ShieldCheck className="w-3.5 h-3.5" /> Secure administrative access</div>
          <h1 className="font-display text-3xl sm:text-[40px] font-bold leading-[1.1] mt-5">GP-SMMS<br /><span className="text-amber-200">Administrative Portal</span></h1>
          <p className="text-orange-50/95 text-sm sm:text-base mt-4 leading-relaxed">Sign in with your official GP-SMMS account. Your menu, data and approval powers are limited to your role and administrative jurisdiction.</p>
          <div className="mt-7 space-y-3 text-sm">
            {['Seven-level role hierarchy from Super Admin to GP Admin and Inspection User', 'Jurisdiction-based access — no cross-district or cross-GP data', 'Every approval and status change is recorded in the audit log', 'Token-protected REST API shared with GeoTrack and Inspection mobile apps'].map((t) => <div key={t} className="flex gap-2.5 items-start"><CheckCircle2 className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" /><span className="text-orange-50/95 leading-snug">{t}</span></div>)}
          </div>
        </div>
        <div className="relative text-[11px] text-orange-100/90">Panchayats and Rural Development Department · Government of West Bengal · GP-SMMS v1.0.0</div>
      </div>

      <div className="flex items-center justify-center p-5 sm:p-8 lg:p-10">
        <div className="w-full max-w-lg">
          <div className="lg:hidden flex items-center gap-3 mb-6"><img src="/images/wb-emblem.png" alt="Emblem" className="h-12 w-auto" /><div><div className="font-display font-bold text-gov-900 text-xl">GP-SMMS</div><div className="text-[11px] text-slate-500">Government of West Bengal</div></div></div>
          <div className="card p-6 sm:p-7 shadow-lift">
            <h2 className="text-2xl font-bold text-slate-900">Officer sign in</h2>
            <p className="text-sm text-slate-500 mt-1">Use the email or employee code given by your administrator.</p>
            {error && <Alert kind="error" className="mt-4">{error}</Alert>}
            <form onSubmit={submit} className="space-y-4 mt-5">
              <Field label="User ID / Official email" required><div className="relative"><User className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><Input value={loginId} onChange={(e) => setLoginId(e.target.value)} required autoComplete="username" placeholder="name@wb.gov.in" className="pl-9" /></div></Field>
              <Field label="Password" required><div className="relative"><Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><Input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" placeholder="Enter your password" className="pl-9 pr-10" /><button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700" aria-label="Show password">{show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div></Field>
              <Button type="submit" loading={busy} className="w-full !py-2.5">Sign in securely <ArrowRight className="w-4 h-4" /></Button>
            </form>
            <div className="mt-5 pt-4 border-t border-orange-100 text-xs text-slate-500 leading-relaxed"><strong className="text-slate-700">Forgot password?</strong> Contact your Block, Sub-Division or District administrator. An administrator can reset your password and give you a one-time temporary password.</div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between mb-2"><div className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Demo accounts (sample test data)</div><span className="text-[11px] text-slate-400">Password: Wb@123456</span></div>
            <div className="grid sm:grid-cols-2 gap-2">
              {DEMO.map((d) => (
                <button key={d.email} type="button" onClick={() => useAccount(d.email)} className={`text-left rounded-xl border p-3 transition group ${loginId === d.email ? 'border-orange-400 bg-orange-200 ring-1 ring-orange-400/30' : 'border-orange-200 bg-orange-100 hover:border-orange-300 hover:bg-orange-200/70'}`}>
                  <div className="text-[12.5px] font-bold text-slate-800 group-hover:text-gov-900">{d.role}</div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{d.email}</div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">{d.desc}</div>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-2">Click a role to fill its demo ID, then press “Sign in securely”.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

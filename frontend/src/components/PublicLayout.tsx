import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { Menu, X, LogIn, Phone, Mail, ExternalLink, Landmark } from 'lucide-react';

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);
  const linkCls = ({ isActive }: { isActive: boolean }) => `px-3 py-2 rounded-lg text-sm font-semibold transition ${isActive ? 'bg-gov-50 text-gov-900' : 'text-slate-600 hover:text-gov-900 hover:bg-orange-100/60'}`;
  return (
    <>
      <div className="gov-strip text-white text-[11px] sm:text-xs">
        <div className="max-w-7xl mx-auto px-4 h-8 flex items-center justify-between gap-3">
          <span className="font-medium tracking-wide truncate">Government of West Bengal · Panchayats and Rural Development Department</span>
          <span className="hidden md:inline text-white/90">Citizen Transparency Portal · No login required</span>
        </div>
      </div>
      <header className="sticky top-0 z-40 bg-orange-100/95 backdrop-blur border-b border-orange-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 h-[72px] flex items-center gap-3">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img src="/images/wb-emblem.png" alt="Government of West Bengal emblem" className="h-12 w-auto object-contain" />
            <div className="min-w-0">
              <div className="font-display font-bold text-gov-900 text-lg sm:text-xl leading-tight tracking-tight">GP-SMMS</div>
              <div className="text-[10.5px] sm:text-[11px] text-slate-500 leading-tight truncate">Gram Panchayat Scheme Management System</div>
            </div>
          </Link>
          <nav className="ml-auto hidden md:flex items-center gap-1">
            <NavLink to="/" end className={linkCls}>Home</NavLink>
            <NavLink to="/portal" className={linkCls}>Citizen Portal</NavLink>
            <a href="/portal#reports" className="px-3 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:text-gov-900 hover:bg-orange-100/60">Public Reports</a>
            <a href="https://wb.gov.in/" target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:text-gov-900 hover:bg-orange-100/60 inline-flex items-center gap-1">WB Portal <ExternalLink className="w-3 h-3" /></a>
            <Link to="/login" className="ml-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gov-800 text-white text-sm font-semibold hover:bg-gov-700 shadow-sm"><LogIn className="w-4 h-4" />Officer Login</Link>
          </nav>
          <button className="md:hidden ml-auto p-2 rounded-lg text-slate-700 hover:bg-orange-100" onClick={() => setOpen((v) => !v)} aria-label="Toggle menu">{open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}</button>
        </div>
        {open && (
          <div className="md:hidden border-t border-orange-200 bg-orange-100 px-4 py-3 space-y-1 shadow-lg">
            <NavLink to="/" end className={linkCls + ' block'}>Home</NavLink>
            <NavLink to="/portal" className={linkCls + ' block'}>Citizen Portal</NavLink>
            <a href="https://wb.gov.in/" target="_blank" rel="noreferrer" className="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-600">Government of West Bengal ↗</a>
            <Link to="/login" className="mt-2 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-gov-800 text-white text-sm font-semibold"><LogIn className="w-4 h-4" />Officer Login</Link>
          </div>
        )}
      </header>
    </>
  );
}

export function PublicFooter() {
  return (
    <footer className="bg-gov-950 text-gov-100 mt-auto">
      <div className="saffron-rule" />
      <div className="max-w-7xl mx-auto px-4 py-10 grid gap-8 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center"><Landmark className="w-6 h-6 text-amber-300" /></div>
            <div><div className="font-display font-bold text-white text-xl">GP-SMMS</div><div className="text-xs text-gov-200">Gram Panchayat Scheme Management System</div></div>
          </div>
          <p className="text-sm text-gov-200/90 mt-4 max-w-xl leading-relaxed">A digital platform of the Panchayats and Rural Development Department, Government of West Bengal, for transparent Gram Panchayat planning, implementation, geo-tagged monitoring, inspection and public accountability.</p>
          <p className="text-[11px] text-amber-200/90 bg-amber-400/10 border border-amber-300/20 rounded-lg px-3 py-2 mt-4 inline-block">Development / test environment: data shown is dummy data, not an official government record.</p>
        </div>
        <div>
          <div className="font-semibold text-white text-sm mb-3">Quick Links</div>
          <ul className="space-y-2 text-sm text-gov-200">
            <li><Link to="/" className="hover:text-white">Home</Link></li>
            <li><Link to="/portal" className="hover:text-white">Citizen Portal</Link></li>
            <li><Link to="/portal#reports" className="hover:text-white">Public Reports</Link></li>
            <li><Link to="/login" className="hover:text-white">Officer Login</Link></li>
            <li><a href="https://prd.wb.gov.in/" target="_blank" rel="noreferrer" className="hover:text-white">PRD Department ↗</a></li>
            <li><a href="https://cmo.wb.gov.in/" target="_blank" rel="noreferrer" className="hover:text-white">Chief Minister's Office ↗</a></li>
          </ul>
        </div>
        <div>
          <div className="font-semibold text-white text-sm mb-3">Helpdesk</div>
          <ul className="space-y-2.5 text-sm text-gov-200">
            <li className="flex gap-2"><Phone className="w-4 h-4 mt-0.5 text-amber-300" /><span>033-2335-3334<br /><span className="text-xs text-gov-300">Panchayats & Rural Development Dept.</span></span></li>
            <li className="flex gap-2"><Mail className="w-4 h-4 mt-0.5 text-amber-300" /><span>micprd2022@gmail.com</span></li>
            <li className="text-xs text-gov-300 leading-relaxed">Joint Administrative Building, 7th Floor, Wing B, Block-HC7, Sector-III, Salt Lake City, Kolkata – 700106</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-gov-300">
          <span>© 2026 Panchayats and Rural Development Department, Government of West Bengal. All rights reserved.</span>
          <span>GP-SMMS v1.0.0 · Designed and developed for e-Governance</span>
        </div>
      </div>
    </footer>
  );
}

export default function PublicLayout() {
  return <div className="min-h-screen flex flex-col"><PublicHeader /><main className="flex-1"><Outlet /></main><PublicFooter /></div>;
}

import { useEffect, useRef, useState, ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api, fmtDateTime } from '../lib/api';
import { canManageUsers, canSetThresholds, isInspector } from '../lib/roles';
import { useToast, Alert, Button, Field, Input, Modal } from './ui';
import { LayoutDashboard, Building2, Wallet, ClipboardList, CheckSquare, FilePlus2, Wrench, FileSignature, Camera, FileText, ShieldCheck, Landmark, IndianRupee, Users, PieChart, Settings, Bell, LogOut, KeyRound, Menu, X, ChevronLeft, ChevronRight, ChevronDown, Phone, Mail, CircleUser, Lock, RefreshCw } from 'lucide-react';

type Item = { to: string; label: string; icon: any; end?: boolean };
type Group = { label: string; items: Item[] };

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const notifRef = useRef<HTMLDivElement>(null); const profileRef = useRef<HTMLDivElement>(null);

  const role = user?.role || '';
  const inspector = isInspector(role);

  const groups: Group[] = inspector ? [
    { label: 'Inspection', items: [ { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }, { to: '/admin/inspections', label: 'Assigned Inspections', icon: ShieldCheck } ] },
  ] : [
    { label: 'Overview', items: [ { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true } ] },
    { label: 'Planning', items: [ { to: '/admin/profile', label: 'GP Profile & Sansads', icon: Building2 }, { to: '/admin/budgets', label: 'Budgets & Form 36', icon: Wallet }, { to: '/admin/activities', label: 'Activities', icon: ClipboardList }, { to: '/admin/approved-plans', label: 'Plan Approval', icon: CheckSquare }, { to: '/admin/supplementary', label: 'Supplementary Plans', icon: FilePlus2 } ] },
    { label: 'Implementation', items: [ { to: '/admin/technical', label: 'Technical Approval', icon: Wrench }, { to: '/admin/administrative', label: 'Work Order', icon: FileSignature }, { to: '/admin/progress', label: 'Physical Progress', icon: Camera }, { to: '/admin/work-orders', label: 'Work Order Register', icon: FileText }, { to: '/admin/inspections', label: 'Inspections', icon: ShieldCheck } ] },
    { label: 'Finance', items: [ { to: '/admin/funds', label: 'Funds, Receipts & Allocations', icon: Landmark }, { to: '/admin/finance', label: 'Final Bill & Payment', icon: IndianRupee } ] },
    { label: 'Administration', items: [ ...(canManageUsers(role) ? [{ to: '/admin/users', label: 'Users & Audit Logs', icon: Users }] : []), { to: '/admin/reports', label: 'Reports', icon: PieChart }, ...(canSetThresholds(role) ? [{ to: '/admin/settings', label: 'Settings', icon: Settings }] : []) ] },
  ];

  const loadNotifs = async () => { try { const d = await api.get('/notifications'); setNotifs(d.data || []); setUnread(d.unread || 0); } catch { /* silent */ } };
  useEffect(() => { loadNotifs(); const t = setInterval(loadNotifs, 60000); return () => clearInterval(t); }, []);
  useEffect(() => { setMobileOpen(false); setNotifOpen(false); setProfileOpen(false); }, [location.pathname]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDoc); return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const doLogout = async () => { await logout(); navigate('/login', { replace: true }); };
  const markAll = async () => { try { await api.post('/notifications/read-all'); loadNotifs(); } catch (e: any) { toast.error(e.message); } };
  const markOne = async (n: any) => { if (!n.is_read) { try { await api.post(`/notifications/${n.id}/read`); loadNotifs(); } catch { /* ignore */ } } };
  const changePwd = async () => {
    setPwdError('');
    if (pwd.next.length < 8) { setPwdError('New password must be at least 8 characters.'); return; }
    if (pwd.next !== pwd.confirm) { setPwdError('New password and confirmation do not match.'); return; }
    setPwdBusy(true);
    try { const d = await api.post('/auth/change-password', { current_password: pwd.current, new_password: pwd.next, new_password_confirmation: pwd.confirm }); toast.success(d.message || 'Password changed.'); setPwdOpen(false); setPwd({ current: '', next: '', confirm: '' }); }
    catch (e: any) { setPwdError(e.message || 'Could not change password.'); } finally { setPwdBusy(false); }
  };

  const linkClass = ({ isActive }: { isActive: boolean }) => `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition group ${isActive ? 'bg-white/15 text-white shadow-sm ring-1 ring-white/10' : 'text-gov-100/80 hover:bg-white/10 hover:text-white'}`;

  const SidebarInner = ({ mini }: { mini: boolean }) => (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-4 space-y-4" style={{ scrollbarColor: 'rgba(255,255,255,.2) transparent' }}>
        {!mini && <div className="px-2 pb-1"><div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300/90">Workspace</div></div>}
        {groups.map((g) => {
          const open = openGroups[g.label] !== false;
          return (
            <div key={g.label}>
              {!mini && <button onClick={() => setOpenGroups((p) => ({ ...p, [g.label]: !open }))} className="w-full flex items-center justify-between px-2 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-gov-200/60 hover:text-gov-100"><span>{g.label}</span><ChevronDown className={`w-3 h-3 transition ${open ? '' : '-rotate-90'}`} /></button>}
              {mini && <div className="mx-2 mb-2 border-t border-white/10" />}
              <div className={`space-y-0.5 ${open ? '' : 'hidden'}`}>
                {g.items.map((it) => <NavLink key={it.to} to={it.to} end={it.end} title={it.label} className={({ isActive }) => `${linkClass({ isActive })} ${mini ? 'justify-center px-2' : ''}`}><it.icon className="w-[18px] h-[18px] shrink-0" />{!mini && <span className="truncate">{it.label}</span>}</NavLink>)}
              </div>
            </div>
          );
        })}
        {!mini && <div className="mx-2 mt-4 rounded-xl bg-white/5 border border-white/10 p-3"><div className="text-[10px] font-bold uppercase tracking-wide text-amber-300">Test environment</div><p className="text-[11px] text-gov-100/70 mt-1 leading-relaxed">All records and accounts are dummy development data. Not official government records.</p></div>}
      </div>
      <div className={`px-3 py-3 border-t border-white/10 text-[10px] text-gov-200/50 ${mini ? 'text-center' : ''}`}>{mini ? 'v1.0' : 'GP-SMMS v1.0.0 · PRD Dept.'}</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-orange-50">
      {/* Header */}
      <header className="fixed top-0 inset-x-0 z-40 no-print">
        <div className="gov-strip text-white text-[10.5px] h-6 flex items-center justify-between px-3 sm:px-5"><span className="truncate font-medium">Government of West Bengal · Panchayats and Rural Development Department</span><span className="hidden sm:inline text-white/80">GP-SMMS Administrative Portal</span></div>
        <div className="bg-orange-100 border-b border-orange-200 h-[60px] px-3 sm:px-4 flex items-center gap-3 shadow-sm">
          <button className="lg:hidden p-2 -ml-1 text-slate-700 rounded-lg hover:bg-orange-100" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu className="w-5 h-5" /></button>
          <Link to="/admin" className="flex items-center gap-2.5 min-w-0">
            <img src="/images/wb-emblem.png" alt="Government of West Bengal emblem" className="h-10 w-auto object-contain shrink-0" />
            <div className="min-w-0 hidden sm:block"><div className="font-display font-bold text-gov-900 text-[17px] leading-tight">GP-SMMS</div><div className="text-[10px] text-slate-500 leading-tight truncate">Gram Panchayat Scheme Management System</div></div>
          </Link>
          <div className="hidden xl:flex items-center gap-2 ml-4 pl-4 border-l border-orange-200 min-w-0">
            <Landmark className="w-4 h-4 text-saffron-700 shrink-0" />
            <div className="min-w-0"><div className="text-[12px] font-semibold text-slate-800 truncate max-w-[260px]">{user?.office_name}</div><div className="text-[10px] text-slate-500">Office / Jurisdiction</div></div>
          </div>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <div ref={notifRef} className="relative">
              <button onClick={() => { setNotifOpen((v) => !v); if (!notifOpen) loadNotifs(); }} className="relative p-2 rounded-lg text-slate-600 hover:bg-orange-100 hover:text-gov-900" aria-label="Notifications"><Bell className="w-5 h-5" />{unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">{unread > 99 ? '99+' : unread}</span>}</button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[min(92vw,380px)] bg-orange-100 rounded-xl border border-orange-200 shadow-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between"><div className="font-bold text-slate-900 text-sm">Notifications {unread > 0 && <span className="ml-1 text-[11px] font-semibold text-red-600">({unread} unread)</span>}</div><button onClick={markAll} className="text-[11px] font-semibold text-gov-800 hover:underline">Mark all read</button></div>
                  <div className="max-h-[360px] overflow-y-auto scrollbar-thin divide-y divide-orange-100">
                    {notifs.length === 0 && <div className="p-5 text-sm text-slate-500 text-center">No notifications yet.</div>}
                    {notifs.map((n) => <button key={n.id} onClick={() => markOne(n)} className={`w-full text-left px-4 py-3 hover:bg-orange-100/60 flex gap-2.5 ${n.is_read ? '' : 'bg-gov-50/60'}`}><span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${n.is_read ? 'bg-orange-200' : 'bg-saffron-600'}`} /><div className="min-w-0"><div className="text-[13px] font-semibold text-slate-800 leading-snug">{n.title}</div><div className="text-[12px] text-slate-600 mt-0.5 leading-snug">{n.message}</div><div className="text-[10.5px] text-slate-400 mt-1">{fmtDateTime(n.created_at)}</div></div></button>)}
                  </div>
                </div>
              )}
            </div>
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-orange-100/60 border border-orange-200">
              <div className="w-8 h-8 rounded-full bg-gov-800 text-white flex items-center justify-center text-xs font-bold shrink-0">{(user?.name || 'U').split(' ').filter(Boolean).slice(-2).map((s) => s[0]).join('').slice(0, 2).toUpperCase()}</div>
              <div className="min-w-0 leading-tight"><div className="text-[12px] font-bold text-slate-900 truncate max-w-[150px]">{user?.name}</div><div className="text-[10px] text-slate-500 truncate max-w-[150px]">{user?.role_label}{user?.designation ? ` · ${user.designation}` : ''}</div><div className="text-[10px] text-slate-400 truncate max-w-[190px]">{user?.mobile} · {user?.email}</div></div>
            </div>
            <div ref={profileRef} className="relative">
              <button onClick={() => setProfileOpen((v) => !v)} className="p-2 rounded-lg text-slate-600 hover:bg-orange-100 hover:text-gov-900" aria-label="Profile menu"><CircleUser className="w-5 h-5" /><ChevronDown className="w-3 h-3 inline -ml-0.5" /></button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-orange-100 rounded-xl border border-orange-200 shadow-2xl overflow-hidden">
                  <div className="px-4 py-3 bg-orange-100/60 border-b border-orange-200"><div className="font-bold text-slate-900 text-sm">{user?.name}</div><div className="text-[11px] text-slate-500">{user?.role_label}</div><div className="text-[11px] text-slate-500 mt-1">{user?.mobile}</div><div className="text-[11px] text-slate-500 break-all">{user?.email}</div></div>
                  <div className="p-1.5">
                    {!inspector && <Link to="/admin/profile" className="flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-700 hover:bg-orange-100"><Building2 className="w-4 h-4" /> My GP profile</Link>}
                    <button onClick={() => { setProfileOpen(false); setPwdOpen(true); setPwdError(''); }} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-700 hover:bg-orange-100"><KeyRound className="w-4 h-4" /> Change password</button>
                    <button onClick={doLogout} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-semibold text-red-700 hover:bg-red-50"><LogOut className="w-4 h-4" /> Sign out</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Sidebar desktop */}
      <aside className={`hidden lg:flex flex-col fixed top-[84px] bottom-0 left-0 z-30 bg-gov-900 text-white transition-all duration-200 ${collapsed ? 'w-[76px]' : 'w-64'} no-print`}>
        <SidebarInner mini={collapsed} />
        <button onClick={() => setCollapsed((v) => !v)} className="absolute -right-3 top-5 w-6 h-6 rounded-full bg-orange-50 border border-orange-200 shadow flex items-center justify-center text-slate-600 hover:text-gov-900" aria-label="Collapse sidebar">{collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}</button>
      </aside>

      {/* Sidebar mobile */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 no-print">
          <div className="absolute inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-[280px] bg-gov-900 text-white flex flex-col shadow-2xl">
            <div className="h-[84px] px-4 flex items-center justify-between border-b border-white/10"><div className="flex items-center gap-2"><img src="/images/wb-emblem.png" alt="Emblem" className="h-9 w-auto bg-white/90 rounded p-0.5" /><div><div className="font-display font-bold">GP-SMMS</div><div className="text-[10px] text-gov-200">Administrative Portal</div></div></div><button onClick={() => setMobileOpen(false)} className="p-2 text-gov-100"><X className="w-5 h-5" /></button></div>
            <div className="flex-1 overflow-hidden"><SidebarInner mini={false} /></div>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className={`pt-[84px] min-h-screen flex flex-col transition-all duration-200 ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-64'}`}>
        <main className="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
          {user?.must_change_password && (
            <Alert kind="warn" className="mb-4">You are using a temporary password. Please change it from the profile menu (top right → Change password).</Alert>
          )}
          <Outlet />
        </main>
        <footer className="no-print border-t border-orange-200 bg-orange-100 px-4 py-4 mt-4">
          <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>© 2026 Panchayats and Rural Development Department, Government of West Bengal · GP-SMMS v1.0.0</span>
            <span className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1"><span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" /> Helpdesk: 033-2335-3334</span><span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" /> micprd2022@gmail.com</span><span className="text-amber-700 font-semibold">Test data only</span></span>
          </div>
        </footer>
      </div>

      <Modal open={pwdOpen} onClose={() => setPwdOpen(false)} title="Change password" subtitle="Use at least 8 characters with letters and numbers." size="sm"
        footer={<><Button variant="outline" onClick={() => setPwdOpen(false)}>Cancel</Button><Button onClick={changePwd} loading={pwdBusy}><Lock className="w-4 h-4" /> Update password</Button></>}>
        {pwdError && <Alert kind="error" className="mb-3">{pwdError}</Alert>}
        <div className="space-y-3">
          <Field label="Current password" required><Input type="password" value={pwd.current} onChange={(e) => setPwd({ ...pwd, current: e.target.value })} autoComplete="current-password" /></Field>
          <Field label="New password" required><Input type="password" value={pwd.next} onChange={(e) => setPwd({ ...pwd, next: e.target.value })} autoComplete="new-password" /></Field>
          <Field label="Confirm new password" required><Input type="password" value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} autoComplete="new-password" /></Field>
        </div>
      </Modal>
    </div>
  );
}

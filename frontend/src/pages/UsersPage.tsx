import { useEffect, useMemo, useState } from 'react';
import { api, fetchFile, fmtDate, fmtDateTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, Tabs } from '../components/ui';
import { Users, Plus, Pencil, UserX, UserCheck, KeyRound, RefreshCw, Upload, Download, Copy, History, Search, ShieldCheck, FileSpreadsheet } from 'lucide-react';

const blankForm = { name: '', email: '', employee_code: '', designation: '', mobile: '', password: '', role_id: '', district_id: '', subdivision_id: '', block_id: '', gp_id: '' };

export default function UsersPage() {
  const { user } = useAuth(); const toast = useToast();
  const [tab, setTab] = useState('users');
  const [options, setOptions] = useState<any>(null);
  const [roles, setRoles] = useState<any[]>([]);
  const [creatable, setCreatable] = useState<string[]>([]);
  const [filters, setFilters] = useState({ q: '', role: '', status: '' });
  const [users, setUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [logFilters, setLogFilters] = useState({ q: '', module: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modal, setModal] = useState<{ open: boolean; edit?: any }>({ open: false });
  const [form, setForm] = useState<any>(blankForm);
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<{ open: boolean; name?: string; email?: string; password?: string; title?: string }>({ open: false });

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkResult, setBulkResult] = useState<any>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/options'), api.get('/users/roles')]).then(([o, r]) => { setOptions(o); setRoles(r.roles || []); }).catch((e) => setError(e.message));
  }, []);

  const loadUsers = async (f = filters) => {
    setLoading(true); setError('');
    try { const q = new URLSearchParams(); if (f.q) q.set('q', f.q); if (f.role) q.set('role', f.role); if (f.status) q.set('status', f.status); const d = await api.get(`/users?${q.toString()}`); setUsers(d.data || []); setCreatable(d.creatable_roles || []); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  const loadLogs = async (f = logFilters) => {
    setLoading(true); setError('');
    try { const q = new URLSearchParams(); if (f.q) q.set('q', f.q); if (f.module) q.set('module', f.module); const d = await api.get(`/users/logs?${q.toString()}`); setLogs(Array.isArray(d) ? d : d.data || []); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (tab === 'users') loadUsers(); else loadLogs(); }, [tab]);
  useEffect(() => { if (tab === 'users' && options) loadUsers(); }, [filters]);

  const availableRoles = useMemo(() => roles.filter((r) => user?.role === 'super_admin' || creatable.includes(r.name) || (modal.edit && r.id === modal.edit.role_id)), [roles, creatable, user, modal.edit]);

  const fDistrict = options?.districts.find((d: any) => Number(d.id) === Number(form.district_id));
  const subdivisions = (options?.subdivisions || []).filter((s: any) => !form.district_id || Number(s.district_id) === Number(form.district_id));
  const blocks = (options?.blocks || []).filter((b: any) => (!form.district_id || Number(b.district_id) === Number(form.district_id)) && (!form.subdivision_id || Number(b.subdivision_id) === Number(form.subdivision_id)));
  const gps = (options?.gram_panchayats || []).filter((g: any) => (!form.district_id || Number(g.district_id) === Number(form.district_id)) && (!form.subdivision_id || Number(g.subdivision_id) === Number(form.subdivision_id)) && (!form.block_id || Number(g.block_id) === Number(form.block_id)));
  const roleName = roles.find((r) => Number(r.id) === Number(form.role_id))?.name || '';
  const showGeo = ['district_admin', 'subdivision_admin', 'block_admin', 'gp_admin', 'inspection_user'].includes(roleName);

  const openAdd = () => { setForm({ ...blankForm, role_id: String(availableRoles.find((r) => r.name === 'gp_admin')?.id || availableRoles[0]?.id || '') }); setModal({ open: true }); };
  const openEdit = (u: any) => {
    setForm({ name: u.name, email: u.email, employee_code: u.employee_code || '', designation: u.designation || '', mobile: u.mobile || '', password: '', role_id: String(u.role_id), district_id: u.district_id ? String(u.district_id) : '', subdivision_id: u.subdivision_id ? String(u.subdivision_id) : '', block_id: u.block_id ? String(u.block_id) : '', gp_id: u.gp_id ? String(u.gp_id) : '' });
    setModal({ open: true, edit: u });
  };
  const setGeo = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));
  const onDistrict = (v: string) => { const d = options.districts.find((x: any) => String(x.id) === v); setGeo({ district_id: v, subdivision_id: '', block_id: '', gp_id: d ? '' : '' }); };
  const onSub = (v: string) => { const s = options.subdivisions.find((x: any) => String(x.id) === v); setGeo({ subdivision_id: v, district_id: s ? String(s.district_id) : form.district_id, block_id: '', gp_id: '' }); };
  const onBlock = (v: string) => { const b = options.blocks.find((x: any) => String(x.id) === v); setGeo({ block_id: v, subdivision_id: b ? String(b.subdivision_id) : form.subdivision_id, district_id: b ? String(b.district_id) : form.district_id, gp_id: '' }); };
  const onGp = (v: string) => { const g = options.gram_panchayats.find((x: any) => String(x.id) === v); setGeo({ gp_id: v, block_id: g ? String(g.block_id) : form.block_id, subdivision_id: g ? String(g.subdivision_id) : form.subdivision_id, district_id: g ? String(g.district_id) : form.district_id }); };

  const save = async () => {
    if (!form.name.trim()) { toast.error('Name is required.'); return; }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { toast.error('Enter a valid email address.'); return; }
    if (!form.role_id) { toast.error('Select a role.'); return; }
    if (form.mobile && !/^\d{10}$/.test(form.mobile)) { toast.error('Mobile must be 10 digits or empty.'); return; }
    if (!modal.edit && (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))) { toast.error('Password must be at least 8 characters and include a letter and a number.'); return; }
    const geoRequired: Record<string, string> = { district_admin: 'district_id', subdivision_admin: 'subdivision_id', block_admin: 'block_id', gp_admin: 'gp_id', inspection_user: 'district_id' };
    if (geoRequired[roleName] && !form[geoRequired[roleName]]) { toast.error(`Select the ${geoRequired[roleName].replace('_id', '').replace('_', '-')} for this role.`); return; }
    setBusy(true);
    try {
      const payload: any = { name: form.name.trim(), email: form.email.trim(), employee_code: form.employee_code.trim() || null, designation: form.designation.trim() || null, mobile: form.mobile || null, role_id: Number(form.role_id), district_id: form.district_id ? Number(form.district_id) : null, subdivision_id: form.subdivision_id ? Number(form.subdivision_id) : null, block_id: form.block_id ? Number(form.block_id) : null, gp_id: form.gp_id ? Number(form.gp_id) : null };
      if (!showGeo) { payload.district_id = null; payload.subdivision_id = null; payload.block_id = null; payload.gp_id = null; }
      let d;
      if (modal.edit) d = await api.put(`/users/${modal.edit.id}`, payload);
      else d = await api.post('/users', { ...payload, password: form.password });
      toast.success(d.message || 'User saved.'); setModal({ open: false }); loadUsers();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const toggle = async (u: any) => { if (!confirm(`${u.is_active ? 'Deactivate' : 'Activate'} ${u.name} (${u.email})?${u.is_active ? ' Their active sessions will be signed out.' : ''}`)) return; try { const d = await api.post(`/users/${u.id}/toggle`); toast.success(d.message); loadUsers(); } catch (e: any) { toast.error(e.message); } };
  const reset = async (u: any) => { if (!confirm(`Reset the password for ${u.name} (${u.email})?\n\nA new temporary password will be generated and active sessions signed out.`)) return; try { const d = await api.post(`/users/${u.id}/reset-password`); setTemp({ open: true, title: 'Temporary password generated', name: u.name, email: u.email, password: d.temporary_password }); loadUsers(); } catch (e: any) { toast.error(e.message); } };
  const copyPwd = (pwd: string) => { navigator.clipboard?.writeText(pwd).then(() => toast.success('Password copied to clipboard.')).catch(() => toast.info('Select and copy the password manually.')); };

  const downloadTemplate = async () => { try { const name = await fetchFile('/users/bulk-template', { fallbackName: 'GP-SMMS-User-Import-Template.xlsx' }); toast.success(`Template downloaded: ${name}`); } catch (e: any) { toast.error(e.message); } };
  const runBulk = async (validateOnly: boolean) => {
    if (!bulkFile) { toast.error('Choose an Excel/CSV file first.'); return; }
    setBulkBusy(true); setBulkResult(null);
    try { const fd = new FormData(); fd.append('file', bulkFile); if (validateOnly) fd.append('validate_only', '1'); const d = await api.form('/users/bulk-import', fd); setBulkResult({ ok: true, ...d }); if (!validateOnly) { toast.success(d.message || 'Users imported.'); loadUsers(); } else toast.success(d.message || 'Validation passed.'); }
    catch (e: any) { setBulkResult({ ok: false, message: e.message, errors: (e as any).errors?.errors || (e as any).data?.errors || [], valid_rows: 0 }); toast.error(e.message); } finally { setBulkBusy(false); }
  };

  const activeUsers = users.filter((u) => u.is_active).length;

  return (
    <div>
      <PageHeader title="Users & Audit Logs" subtitle="Create and manage GP-SMMS accounts within your jurisdiction. Role and geography rules are enforced by the backend, so you can create only roles below your own authority and only inside your jurisdiction." icon={<Users className="w-5 h-5" />}
        actions={<><Button variant="secondary" onClick={() => { setBulkOpen(true); setBulkFile(null); setBulkResult(null); }}><Upload className="w-4 h-4" /> Bulk import</Button><Button onClick={openAdd}><Plus className="w-4 h-4" /> Add user</Button></>} />
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-2 pt-1"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'users', label: 'Users', count: users.length }, { key: 'logs', label: 'Audit logs', count: logs.length }]} /></div>
        {tab === 'users' ? (
          <>
            <div className="p-4 border-b border-orange-100 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <Field label="Search"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><Input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Name, email, code or mobile" className="pl-9" /></div></Field>
              <Field label="Role"><Select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}><option value="">All roles</option>{roles.filter((r) => user?.role === 'super_admin' || r.name !== 'super_admin').map((r) => <option key={r.id} value={r.name}>{r.label}</option>)}</Select></Field>
              <Field label="Status"><Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option></Select></Field>
              <div className="text-xs text-slate-500 pb-2 flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-gov-700" /> {activeUsers} active of {users.length} listed</div>
            </div>
            {loading ? <Spinner /> : users.length === 0 ? <EmptyState title="No users found" text="Change the filters or create a new user." /> : (
              <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
                <thead><tr><th>User</th><th>Role</th><th>Jurisdiction / Office</th><th>Mobile</th><th>Status</th><th>Last login</th><th className="text-right">Actions</th></tr></thead>
                <tbody>{users.map((u: any) => (
                  <tr key={u.id}>
                    <td><div className="font-semibold text-[13px] text-slate-900">{u.name}</div><div className="text-[11px] text-slate-500 break-all">{u.email}</div><div className="text-[11px] text-slate-400">{u.employee_code || 'No employee code'}{u.designation ? ` · ${u.designation}` : ''}</div></td>
                    <td className="text-[12px]"><span className="inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gov-50 text-gov-800 border border-gov-100">{u.role_label}</span><div className="text-[10.5px] text-slate-400 mt-0.5">Level {u.role_level}</div></td>
                    <td className="text-[12px]">{u.gp ? `${u.gp} GP` : u.block ? `${u.block} Block` : u.subdivision ? `${u.subdivision} Sub-Division` : u.district ? `${u.district} District` : 'West Bengal'}<div className="text-[11px] text-slate-500">{[u.district && !u.gp ? u.district : '', u.subdivision && !u.block && !u.gp ? u.subdivision : '', u.block && !u.gp ? u.block : ''].filter(Boolean).join(' · ')}</div></td>
                    <td className="text-[12px] whitespace-nowrap">{u.mobile || '—'}</td>
                    <td><span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${u.is_active ? 'bg-orange-100 text-orange-800 border-orange-300' : 'bg-red-50 text-red-700 border-red-200'}`}>{u.is_active ? 'Active' : 'Inactive'}</span>{u.must_change_password ? <div className="text-[10px] text-amber-700 mt-1">Must change password</div> : null}</td>
                    <td className="text-[11px] text-slate-500 whitespace-nowrap">{u.last_login_at ? fmtDateTime(u.last_login_at) : 'Never'}</td>
                    <td><div className="flex justify-end gap-1 flex-wrap"><button onClick={() => openEdit(u)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-800" title="Edit user"><Pencil className="w-4 h-4" /></button><button onClick={() => reset(u)} className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-800" title="Reset password"><KeyRound className="w-4 h-4" /></button>{u.id !== user?.id && <button onClick={() => toggle(u)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-800" title={u.is_active ? 'Deactivate user' : 'Activate user'}>{u.is_active ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}</button>}</div></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </>
        ) : (
          <>
            <div className="p-4 border-b border-orange-100 grid sm:grid-cols-3 gap-3 items-end">
              <Field label="Search description"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><Input value={logFilters.q} onChange={(e) => setLogFilters({ ...logFilters, q: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') loadLogs(); }} placeholder="e.g. approved, payment, created" className="pl-9" /></div></Field>
              <Field label="Module"><Select value={logFilters.module} onChange={(e) => setLogFilters({ ...logFilters, module: e.target.value })}><option value="">All modules</option>{['auth', 'users', 'activity', 'budget', 'gp_profile', 'sansads', 'supplementary', 'technical_approvals', 'work_orders', 'physical_progress', 'inspection_requests', 'finance', 'funds', 'settings', 'reports'].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
              <Button variant="outline" onClick={() => loadLogs()}><History className="w-4 h-4" /> Apply filters</Button>
            </div>
            {loading ? <Spinner /> : logs.length === 0 ? <EmptyState title="No audit log entries found" /> : (
              <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
                <thead><tr><th>Date & time</th><th>User</th><th>Module</th><th>Action</th><th>Description</th><th>IP address</th></tr></thead>
                <tbody>{logs.map((l: any) => <tr key={l.id}><td className="text-[11.5px] text-slate-500 whitespace-nowrap">{fmtDateTime(l.created_at)}</td><td><div className="text-[12px] font-semibold text-slate-800">{l.user_name || 'System'}</div><div className="text-[10.5px] text-slate-500 break-all">{l.user_email || '—'}</div></td><td><span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-orange-100 text-slate-700">{l.module}</span></td><td className="font-mono text-[11px] text-gov-800">{l.action}</td><td className="text-[12px] text-slate-700 max-w-[420px]">{l.description}</td><td className="text-[11px] text-slate-500 whitespace-nowrap">{l.ip_address || '—'}</td></tr>)}</tbody>
              </table></div>
            )}
          </>
        )}
      </Card>
      <p className="text-[11px] text-slate-500 mt-3">Showing up to 500 users and 300 recent audit entries. Audit logs record sign-ins, approvals, payments, document uploads and every workflow action with user, time and IP address.</p>

      {/* Add / edit modal */}
      <Modal open={modal.open} onClose={() => setModal({ open: false })} title={modal.edit ? `Edit user – ${modal.edit.name}` : 'Add new user'} subtitle="Role and jurisdiction together decide the menu, data and approval powers of the user." size="lg"
        footer={<><Button variant="outline" onClick={() => setModal({ open: false })}>Cancel</Button><Button loading={busy} onClick={save}>{modal.edit ? 'Update user' : 'Create user'}</Button></>}>
        {modal.edit && <Alert kind="info" className="mb-3">To change the password, use the “Reset password” action on the user row. Editing the user does not change the password.</Alert>}
        <div className="grid sm:grid-cols-2 gap-3.5">
          <Field label="Full name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Smt. Ananya Ghosh" maxLength={150} /></Field>
          <Field label="Official email (login ID)" required><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@wb.gov.in" /></Field>
          <Field label="Employee code"><Input value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} placeholder="Optional unique code" /></Field>
          <Field label="Designation"><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="e.g. Block Development Officer" /></Field>
          <Field label="Mobile"><Input value={form.mobile} maxLength={10} onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '') })} placeholder="10 digits" /></Field>
          <Field label="Role" required><Select value={form.role_id} onChange={(e) => { setForm({ ...form, role_id: e.target.value, district_id: '', subdivision_id: '', block_id: '', gp_id: '' }); }}>{!form.role_id && <option value="">Select role</option>}{availableRoles.map((r) => <option key={r.id} value={r.id}>{r.label} (level {r.level})</option>)}</Select></Field>
          {!modal.edit && <Field label="Temporary password" required hint="Minimum 8 characters, with at least one letter and one number. The user must change it at first sign-in." className="sm:col-span-2"><Input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="e.g. Wb@Temp2026" autoComplete="new-password" /></Field>}
        </div>
        {roleName && (showGeo || roleName === 'state_admin' || roleName === 'super_admin') && (
          <div className="mt-4 rounded-xl border border-orange-200 p-4">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">Jurisdiction {roleName === 'inspection_user' ? '(district required; Sub-Division / Block / GP optional to limit area)' : roleName === 'district_admin' ? '(district required)' : roleName === 'subdivision_admin' ? '(district and Sub-Division required)' : roleName === 'block_admin' ? '(Block required)' : roleName === 'gp_admin' ? '(Gram Panchayat required)' : '(state-wide; no geography needed)'}</div>
            {showGeo ? <div className="grid sm:grid-cols-2 gap-3">
              <Field label={`District${['district_admin', 'inspection_user'].includes(roleName) ? ' *' : ''}`}><Select value={form.district_id} onChange={(e) => onDistrict(e.target.value)}><option value="">Select district</option>{options?.districts.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
              <Field label={`Sub-Division${roleName === 'subdivision_admin' ? ' *' : ''}`}><Select value={form.subdivision_id} onChange={(e) => onSub(e.target.value)} disabled={!form.district_id}><option value="">Select Sub-Division</option>{subdivisions.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
              <Field label={`Block${roleName === 'block_admin' ? ' *' : ''}`}><Select value={form.block_id} onChange={(e) => onBlock(e.target.value)} disabled={!form.subdivision_id && !form.district_id}><option value="">Select Block</option>{blocks.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              <Field label={`Gram Panchayat${roleName === 'gp_admin' ? ' *' : ''}`}><Select value={form.gp_id} onChange={(e) => onGp(e.target.value)} disabled={!form.block_id && !form.subdivision_id && !form.district_id}><option value="">Select Gram Panchayat</option>{gps.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
            </div> : <div className="text-sm text-slate-600">This account works across all districts and Gram Panchayats. No district, block or GP is assigned.</div>}
          </div>
        )}
      </Modal>

      {/* Temporary password modal */}
      <Modal open={temp.open} onClose={() => setTemp({ open: false })} title={temp.title || 'Temporary password'} size="sm" footer={<Button onClick={() => setTemp({ open: false })}>Close</Button>}>
        <Alert kind="warn" className="mb-3">This temporary password is shown only once. Share it securely with the user. They must change it after signing in.</Alert>
        <div className="rounded-xl border border-orange-200 bg-orange-100/60 p-4 text-center"><div className="text-xs text-slate-500">{temp.name} · {temp.email}</div><div className="font-mono text-xl font-bold text-gov-900 mt-2 select-all">{temp.password}</div><Button size="sm" variant="outline" className="mt-3" onClick={() => copyPwd(temp.password || '')}><Copy className="w-3.5 h-3.5" /> Copy password</Button></div>
      </Modal>

      {/* Bulk modal */}
      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title="Bulk import users from Excel" subtitle="Download the template, fill one user per row, then validate and import." size="lg" footer={<Button variant="outline" onClick={() => setBulkOpen(false)}>Close</Button>}>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={downloadTemplate}><Download className="w-4 h-4" /> Download Excel template</Button></div>
          <Alert kind="info">Allowed roles and jurisdictions depend on your account. Rows outside your authority fail validation, and no users are imported until every row is valid.</Alert>
          <Field label="Excel / CSV file" hint="Columns follow the template. Maximum 5 MB."><input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => { setBulkFile(e.target.files?.[0] || null); setBulkResult(null); }} className="block w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800" /></Field>
          <div className="flex flex-wrap gap-2"><Button variant="outline" loading={bulkBusy} disabled={!bulkFile} onClick={() => runBulk(true)}><FileSpreadsheet className="w-4 h-4" /> Validate only</Button><Button loading={bulkBusy} disabled={!bulkFile} onClick={() => runBulk(false)}><Upload className="w-4 h-4" /> Import users</Button></div>
          {bulkResult && (
            <div className="rounded-xl border border-orange-200 overflow-hidden">
              <div className={`px-4 py-3 text-sm font-semibold ${bulkResult.ok ? 'bg-orange-100 text-orange-900' : 'bg-red-50 text-red-900'}`}>{bulkResult.message}</div>
              {bulkResult.valid_rows !== undefined && bulkResult.ok && <div className="px-4 py-2.5 text-xs text-slate-600 border-t border-orange-100">Valid rows: <strong>{bulkResult.valid_rows}</strong></div>}
              {Array.isArray(bulkResult.errors) && bulkResult.errors.length > 0 && <div className="max-h-52 overflow-y-auto divide-y divide-orange-100 border-t border-orange-100">{bulkResult.errors.map((er: any, i: number) => <div key={i} className="px-4 py-2 text-[12px] text-red-800"><strong>Row {er.row}{er.email ? ` (${er.email})` : ''}:</strong> {Array.isArray(er.messages) ? er.messages.join('; ') : (er.message || JSON.stringify(er))}</div>)}</div>}
              {Array.isArray(bulkResult.created) && bulkResult.created.length > 0 && <div className="max-h-64 overflow-y-auto divide-y divide-orange-100 border-t border-orange-100">{bulkResult.created.map((c: any, i: number) => <div key={i} className="px-4 py-2.5 text-[12px] flex flex-wrap items-center justify-between gap-2"><div><strong>{c.name}</strong><div className="text-slate-500 break-all">{c.email} · {c.role}</div></div><div className="flex items-center gap-2"><span className="font-mono font-bold text-gov-900">{c.temporary_password}</span><button onClick={() => copyPwd(c.temporary_password)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100" title="Copy password"><Copy className="w-3.5 h-3.5" /></button></div></div>)}</div>}
              {Array.isArray(bulkResult.created) && bulkResult.created.length > 0 && <div className="px-4 py-2.5 bg-amber-50 text-[11px] text-amber-900 border-t border-amber-100">Copy these temporary passwords now. They are not shown again.</div>}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

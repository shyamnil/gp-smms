import { useEffect, useState } from 'react';
import { api, todayISO } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, Textarea } from '../components/ui';
import { Building2, Save, Plus, Pencil, Trash2, Users, UserRound, Phone, Mail, MapPin, RefreshCw } from 'lucide-react';

export default function GpProfilePage() {
  const { user } = useAuth(); const toast = useToast();
  const isGp = user?.role === 'gp_admin';
  const [options, setOptions] = useState<any>(null);
  const [gpId, setGpId] = useState<number | ''>(isGp ? (user?.office?.gp_id || '') : '');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [contact, setContact] = useState({ contact_person: '', mobile: '', alt_mobile: '', email: '', office_contact: '' });
  const [saving, setSaving] = useState(false);

  // Sansad modal
  const [sansadModal, setSansadModal] = useState<{ open: boolean; mode: 'add' | 'edit'; id?: number }>({ open: false, mode: 'add' });
  const [sansadForm, setSansadForm] = useState({ number: '', name: '', population: '' });
  // Member modal
  const [memberModal, setMemberModal] = useState<{ open: boolean; mode: 'add' | 'edit'; sansadId?: number; id?: number }>({ open: false, mode: 'add' });
  const [memberForm, setMemberForm] = useState({ name: '', designation: 'Sansad Member', mobile: '', gender: '', ward_no: '' });
  // Staff modal
  const [staffModal, setStaffModal] = useState<{ open: boolean; mode: 'add' | 'edit'; id?: number }>({ open: false, mode: 'add' });
  const [staffForm, setStaffForm] = useState({ name: '', designation: '', mobile: '', email: '', employee_code: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/options').then((o) => {
      setOptions(o);
      if (isGp) setGpId(user?.office?.gp_id || o.gram_panchayats[0]?.id || '');
      else if (o.gram_panchayats[0]) setGpId(o.gram_panchayats[0].id);
    }).catch((e) => setError(e.message));
  }, []);

  const load = async (id: number | '' = gpId) => {
    if (!id) return;
    setLoading(true); setError('');
    try {
      const d = await api.get(isGp ? '/gp-profile' : `/gp-profile/${id}`);
      setData(d);
      const p = d.profile || {};
      setContact({ contact_person: p.contact_person || '', mobile: p.mobile || '', alt_mobile: p.alt_mobile || '', email: p.email || '', office_contact: p.office_contact || '' });
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (gpId) load(gpId); }, [gpId]);

  const saveContact = async () => {
    if (!contact.contact_person.trim()) { toast.error('Contact person is required.'); return; }
    if (!/^\d{10}$/.test(contact.mobile)) { toast.error('Mobile number must be 10 digits.'); return; }
    if (contact.alt_mobile && !/^\d{10}$/.test(contact.alt_mobile)) { toast.error('Alternate mobile must be 10 digits or empty.'); return; }
    setSaving(true);
    try { const d = await api.put(`/gp-profile/${gpId}`, { ...contact, alt_mobile: contact.alt_mobile || null, email: contact.email || null, office_contact: contact.office_contact || null }); toast.success(d.message || 'Contact information updated.'); load(); }
    catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };

  const openSansad = (s?: any) => { setSansadForm(s ? { number: String(s.number), name: s.name, population: String(s.population ?? '') } : { number: String((data?.sansads?.length || 0) + 1), name: '', population: '' }); setSansadModal({ open: true, mode: s ? 'edit' : 'add', id: s?.id }); };
  const saveSansad = async () => {
    if (!sansadForm.name.trim() || !sansadForm.number) { toast.error('Sansad number and name are required.'); return; }
    setBusy(true);
    try {
      const payload = { number: Number(sansadForm.number), name: sansadForm.name.trim(), population: sansadForm.population ? Number(sansadForm.population) : 0 };
      const d = sansadModal.mode === 'add' ? await api.post('/sansads', { gp_id: gpId, ...payload }) : await api.put(`/sansads/${sansadModal.id}`, payload);
      toast.success(d.message); setSansadModal({ open: false, mode: 'add' }); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const deleteSansad = async (s: any) => {
    if (!confirm(`Delete Sansad ${s.number} – ${s.name}? This also removes its members.`)) return;
    try { const d = await api.del(`/sansads/${s.id}`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); }
  };
  const openMember = (sansadId: number, m?: any) => { setMemberForm(m ? { name: m.name || '', designation: m.designation || 'Sansad Member', mobile: m.mobile || '', gender: m.gender || '', ward_no: m.ward_no || '' } : { name: '', designation: 'Sansad Member', mobile: '', gender: '', ward_no: '' }); setMemberModal({ open: true, mode: m ? 'edit' : 'add', sansadId, id: m?.id }); };
  const saveMember = async () => {
    if (!memberForm.name.trim()) { toast.error('Member name is required.'); return; }
    if (memberForm.mobile && !/^\d{10}$/.test(memberForm.mobile)) { toast.error('Mobile must be 10 digits or empty.'); return; }
    setBusy(true);
    try {
      const payload = { ...memberForm, name: memberForm.name.trim(), mobile: memberForm.mobile || null, gender: memberForm.gender || null, ward_no: memberForm.ward_no || null };
      const d = memberModal.mode === 'add' ? await api.post(`/sansads/${memberModal.sansadId}/members`, payload) : await api.put(`/sansad-members/${memberModal.id}`, payload);
      toast.success(d.message); setMemberModal({ open: false, mode: 'add' }); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const deleteMember = async (m: any) => { if (!confirm(`Remove ${m.name} from this Sansad?`)) return; try { const d = await api.del(`/sansad-members/${m.id}`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); } };

  const openStaff = (s?: any) => { setStaffForm(s ? { name: s.name || '', designation: s.designation || '', mobile: s.mobile || '', email: s.email || '', employee_code: s.employee_code || '' } : { name: '', designation: '', mobile: '', email: '', employee_code: '' }); setStaffModal({ open: true, mode: s ? 'edit' : 'add', id: s?.id }); };
  const saveStaff = async () => {
    if (!staffForm.name.trim() || !staffForm.designation.trim()) { toast.error('Name and designation are required.'); return; }
    if (staffForm.mobile && !/^\d{10}$/.test(staffForm.mobile)) { toast.error('Mobile must be 10 digits or empty.'); return; }
    setBusy(true);
    try {
      const payload = { ...staffForm, gp_id: gpId, name: staffForm.name.trim(), designation: staffForm.designation.trim(), mobile: staffForm.mobile || null, email: staffForm.email || null, employee_code: staffForm.employee_code || null };
      const d = staffModal.mode === 'add' ? await api.post('/staff', payload) : await api.put(`/staff/${staffModal.id}`, payload);
      toast.success(d.message); setStaffModal({ open: false, mode: 'add' }); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const deleteStaff = async (s: any) => { if (!confirm(`Delete staff member ${s.name}?`)) return; try { const d = await api.del(`/staff/${s.id}`); toast.success(d.message); load(); } catch (e: any) { toast.error(e.message); } };

  const membersOf = (sansadId: number) => (data?.members || []).filter((m: any) => m.sansad_id === sansadId);

  return (
    <div>
      <PageHeader title="GP Profile, Sansads & Staff" subtitle="Master GP details come from higher-level administrators. The Gram Panchayat can edit contact fields, Sansads, members and staff." icon={<Building2 className="w-5 h-5" />}
        actions={<div className="flex gap-2 items-center">{!isGp && <Select value={gpId} onChange={(e) => setGpId(Number(e.target.value))} className="!w-auto min-w-[180px]">{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select>}<Button variant="outline" size="sm" onClick={() => load()}><RefreshCw className="w-3.5 h-3.5" /> Refresh</Button></div>} />
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      {loading || !data ? <Spinner /> : (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5"><div className="w-10 h-10 rounded-xl bg-gov-800 text-white flex items-center justify-center"><Building2 className="w-5 h-5" /></div><div><h2 className="text-xl font-bold text-slate-900">{data.gp.name} Gram Panchayat</h2><div className="text-xs text-slate-500">{data.gp.block_name} Block · {data.gp.subdivision_name} Sub-Division · {data.gp.district_name}</div></div></div>
                <div className="flex flex-wrap gap-2 mt-4"><span className="text-[11px] font-semibold bg-orange-100 text-slate-700 rounded-full px-2.5 py-1">GP Code: {data.gp.code}</span><span className="text-[11px] font-semibold bg-orange-100 text-slate-700 rounded-full px-2.5 py-1">Population: {Number(data.gp.population).toLocaleString('en-IN')}</span><span className="text-[11px] font-semibold bg-orange-100 text-slate-700 rounded-full px-2.5 py-1">{data.sansads.length} Sansads</span><span className="text-[11px] font-semibold bg-orange-100 text-slate-700 rounded-full px-2.5 py-1">{data.staff.length} Staff</span></div>
              </div>
              <div className="rounded-xl bg-orange-100/60 border border-orange-200 p-3 text-xs text-slate-500 max-w-sm flex gap-2"><MapPin className="w-4 h-4 text-gov-700 shrink-0 mt-0.5" /><span>Only contact fields are editable here. GP name, code, block, sub-division, district and population are master data maintained by higher authorities.</span></div>
            </div>
          </Card>

          <div className="grid xl:grid-cols-[0.95fr_1.05fr] gap-5">
            <Card className="p-5">
              <h3 className="font-bold text-slate-900 flex items-center gap-2"><Phone className="w-4 h-4 text-gov-700" /> Contact information</h3>
              <p className="text-xs text-slate-500 mt-1">These details are shown on the public Citizen Portal. Alternate mobile is kept private.</p>
              <div className="grid sm:grid-cols-2 gap-3.5 mt-4">
                <Field label="Contact person" required className="sm:col-span-2"><Input value={contact.contact_person} onChange={(e) => setContact({ ...contact, contact_person: e.target.value })} placeholder="Name of GP contact person" /></Field>
                <Field label="Official mobile" required><Input value={contact.mobile} maxLength={10} onChange={(e) => setContact({ ...contact, mobile: e.target.value.replace(/\D/g, '') })} placeholder="10-digit mobile" /></Field>
                <Field label="Alternate mobile (private)"><Input value={contact.alt_mobile} maxLength={10} onChange={(e) => setContact({ ...contact, alt_mobile: e.target.value.replace(/\D/g, '') })} placeholder="Optional" /></Field>
                <Field label="Official email"><Input type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} placeholder="gp@example.in" /></Field>
                <Field label="Office contact"><Input value={contact.office_contact} onChange={(e) => setContact({ ...contact, office_contact: e.target.value })} placeholder="STD code-number" /></Field>
              </div>
              <div className="mt-4 flex justify-end"><Button onClick={saveContact} loading={saving}><Save className="w-4 h-4" /> Save contact information</Button></div>
            </Card>
            <Card className="p-5">
              <h3 className="font-bold text-slate-900 flex items-center gap-2"><UserRound className="w-4 h-4 text-gov-700" /> Gram Panchayat staff</h3>
              <div className="overflow-x-auto mt-3">
                {data.staff.length === 0 ? <EmptyState title="No staff recorded" text="Add GP staff such as Secretary, Nirman Sahayak, GP Sahayak and others." /> : (
                  <table className="table-base"><thead><tr><th>Name</th><th>Designation</th><th>Mobile</th><th></th></tr></thead><tbody>
                    {data.staff.map((s: any) => <tr key={s.id}><td><div className="font-semibold text-[13px]">{s.name}</div><div className="text-[11px] text-slate-500">{s.email || s.employee_code || '—'}</div></td><td className="text-[12px]">{s.designation}</td><td className="text-[12px] whitespace-nowrap">{s.mobile || '—'}</td><td><div className="flex gap-1"><button onClick={() => openStaff(s)} className="p-1.5 rounded-lg text-slate-500 hover:bg-orange-100 hover:text-gov-800" title="Edit staff"><Pencil className="w-3.5 h-3.5" /></button><button onClick={() => deleteStaff(s)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700" title="Delete staff"><Trash2 className="w-3.5 h-3.5" /></button></div></td></tr>)}
                  </tbody></table>
                )}
              </div>
              <div className="mt-3 flex justify-end"><Button size="sm" variant="secondary" onClick={() => openStaff()}><Plus className="w-3.5 h-3.5" /> Add staff</Button></div>
            </Card>
          </div>

          <Card className="p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4"><div><h3 className="font-bold text-slate-900 flex items-center gap-2"><Users className="w-4 h-4 text-gov-700" /> Sansads and Sansad members</h3><p className="text-xs text-slate-500 mt-1">Sansad-wise list with member names and designations. Personal mobile numbers are not shown publicly.</p></div><Button size="sm" onClick={() => openSansad()}><Plus className="w-3.5 h-3.5" /> Add Sansad</Button></div>
            {data.sansads.length === 0 ? <EmptyState title="No Sansads added" text="Add Sansads to organise activities and members." /> : (
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {data.sansads.map((s: any) => (
                  <div key={s.id} className="rounded-xl border border-orange-200 overflow-hidden flex flex-col">
                    <div className="bg-gov-50 border-b border-gov-100 px-4 py-3 flex items-start justify-between gap-2">
                      <div><div className="text-[11px] font-bold uppercase tracking-wide text-gov-700">Sansad {s.number}</div><div className="font-semibold text-gov-950 text-sm leading-snug mt-0.5">{s.name}</div><div className="text-[11px] text-slate-500 mt-1">Population: {Number(s.population || 0).toLocaleString('en-IN')}</div></div>
                      <div className="flex gap-1 shrink-0"><button onClick={() => openSansad(s)} className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-gov-800" title="Edit Sansad"><Pencil className="w-3.5 h-3.5" /></button><button onClick={() => deleteSansad(s)} className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-red-700" title="Delete Sansad"><Trash2 className="w-3.5 h-3.5" /></button></div>
                    </div>
                    <div className="flex-1 divide-y divide-orange-100">
                      {membersOf(s.id).length === 0 ? <div className="px-4 py-4 text-xs text-slate-500">No members added to this Sansad.</div> : membersOf(s.id).map((m: any) => (
                        <div key={m.id} className="px-4 py-2.5 flex items-start justify-between gap-2"><div><div className="text-[13px] font-semibold text-slate-800">{m.name}</div><div className="text-[11px] text-slate-500">{m.designation}{m.ward_no ? ` · Ward ${m.ward_no}` : ''}{m.mobile ? ` · ${m.mobile}` : ''}</div></div><div className="flex gap-0.5 shrink-0"><button onClick={() => openMember(s.id, m)} className="p-1.5 rounded-lg text-slate-400 hover:bg-orange-100 hover:text-gov-800" title="Edit member"><Pencil className="w-3.5 h-3.5" /></button><button onClick={() => deleteMember(m)} className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700" title="Remove member"><Trash2 className="w-3.5 h-3.5" /></button></div></div>
                      ))}
                    </div>
                    <div className="px-4 py-2.5 bg-orange-100/60 border-t border-orange-100"><Button size="xs" variant="outline" onClick={() => openMember(s.id)}><Plus className="w-3 h-3" /> Add member</Button></div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal open={sansadModal.open} onClose={() => setSansadModal({ open: false, mode: 'add' })} title={sansadModal.mode === 'add' ? 'Add Sansad' : 'Edit Sansad'} size="sm" footer={<><Button variant="outline" onClick={() => setSansadModal({ open: false, mode: 'add' })}>Cancel</Button><Button loading={busy} onClick={saveSansad}><Save className="w-4 h-4" /> Save Sansad</Button></>}>
        <div className="space-y-3"><Field label="Sansad number" required><Input type="number" min={1} value={sansadForm.number} onChange={(e) => setSansadForm({ ...sansadForm, number: e.target.value })} /></Field><Field label="Sansad name" required><Input value={sansadForm.name} onChange={(e) => setSansadForm({ ...sansadForm, name: e.target.value })} placeholder="e.g. Srirampur – Uttar Para (Sansad I)" /></Field><Field label="Population"><Input type="number" min={0} value={sansadForm.population} onChange={(e) => setSansadForm({ ...sansadForm, population: e.target.value })} placeholder="Optional" /></Field></div>
      </Modal>

      <Modal open={memberModal.open} onClose={() => setMemberModal({ open: false, mode: 'add' })} title={memberModal.mode === 'add' ? 'Add Sansad Member' : 'Edit Sansad Member'} size="sm" footer={<><Button variant="outline" onClick={() => setMemberModal({ open: false, mode: 'add' })}>Cancel</Button><Button loading={busy} onClick={saveMember}><Save className="w-4 h-4" /> Save Member</Button></>}>
        <div className="grid sm:grid-cols-2 gap-3"><Field label="Member name" required className="sm:col-span-2"><Input value={memberForm.name} onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })} /></Field><Field label="Designation"><Input value={memberForm.designation} onChange={(e) => setMemberForm({ ...memberForm, designation: e.target.value })} placeholder="Sansad Member / Pradhan / Upa-Pradhan" /></Field><Field label="Ward number"><Input value={memberForm.ward_no} onChange={(e) => setMemberForm({ ...memberForm, ward_no: e.target.value })} /></Field><Field label="Mobile (not public)"><Input value={memberForm.mobile} maxLength={10} onChange={(e) => setMemberForm({ ...memberForm, mobile: e.target.value.replace(/\D/g, '') })} placeholder="Optional, 10 digits" /></Field><Field label="Gender"><Select value={memberForm.gender} onChange={(e) => setMemberForm({ ...memberForm, gender: e.target.value })}><option value="">Not specified</option><option>Male</option><option>Female</option><option>Other</option></Select></Field></div>
      </Modal>

      <Modal open={staffModal.open} onClose={() => setStaffModal({ open: false, mode: 'add' })} title={staffModal.mode === 'add' ? 'Add GP Staff' : 'Edit GP Staff'} size="sm" footer={<><Button variant="outline" onClick={() => setStaffModal({ open: false, mode: 'add' })}>Cancel</Button><Button loading={busy} onClick={saveStaff}><Save className="w-4 h-4" /> Save Staff</Button></>}>
        <div className="grid sm:grid-cols-2 gap-3"><Field label="Full name" required className="sm:col-span-2"><Input value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} /></Field><Field label="Designation" required><Input value={staffForm.designation} onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })} placeholder="GP Secretary / Nirman Sahayak" /></Field><Field label="Employee code"><Input value={staffForm.employee_code} onChange={(e) => setStaffForm({ ...staffForm, employee_code: e.target.value })} /></Field><Field label="Mobile"><Input value={staffForm.mobile} maxLength={10} onChange={(e) => setStaffForm({ ...staffForm, mobile: e.target.value.replace(/\D/g, '') })} /></Field><Field label="Email"><Input type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} /></Field></div>
      </Modal>
    </div>
  );
}

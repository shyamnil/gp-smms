import { useEffect, useMemo, useState } from 'react';
import { api, fetchFile, money, shortMoney, fmtDate, fmtDateTime, todayISO } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast, Alert, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea, KeyValue } from '../components/ui';
import { FilePlus2, Plus, Eye, RefreshCw, Download, Upload, Trash2, Send, CheckCircle2, ArrowLeft, FileText, X, Paperclip, Clock, Ban, Search } from 'lucide-react';

const STATUSES = ['Draft', 'Submitted to Sub-Division', 'Verified by Sub-Division', 'Recommended by Block', 'Approved by District', 'Returned', 'Rejected'];
const emptyNew = { name: '', fund_id: '', sansad_id: '', scheme_category: '', amount: '', location: '', description: '', remarks: '' };

export default function SupplementaryPage() {
  const { user } = useAuth(); const toast = useToast();
  const role = user?.role || '';
  const isGp = role === 'gp_admin', isBlock = role === 'block_admin', isSD = role === 'subdivision_admin', isDistrict = role === 'district_admin', isSuper = role === 'super_admin';
  const canCreate = isGp || isBlock || isSuper;
  const [options, setOptions] = useState<any>(null);
  const [filters, setFilters] = useState({ status: '', financial_year_id: '', origin_level: '', q: '' });
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number[]>([]);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cForm, setCForm] = useState({ gp_id: '', financial_year_id: '', title: '', origin_level: 'GP' });
  const [abandonedAvail, setAbandonedAvail] = useState<any[]>([]);
  const [pickedAbandoned, setPickedAbandoned] = useState<number[]>([]);
  const [gpSansads, setGpSansads] = useState<any[]>([]);
  const [newItems, setNewItems] = useState<any[]>([]);
  const [nItem, setNItem] = useState<any>(emptyNew);
  const [newMainItems, setNewMainItems] = useState<any[]>([]);
  const [aItem, setAItem] = useState<any>(emptyNew);
  const [creating, setCreating] = useState(false);

  // Detail modal
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [dLoading, setDLoading] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [approvalDate, setApprovalDate] = useState(todayISO());
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('template');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addItem, setAddItem] = useState<any>(emptyNew);
  const [aAddItem, setAAddItem] = useState<any>(emptyNew);
  const [availAbandoned, setAvailAbandoned] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  // Bulk modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkRemarks, setBulkRemarks] = useState('');
  const [bulkDate, setBulkDate] = useState(todayISO());
  const [bulkFile, setBulkFile] = useState<File | null>(null);

  useEffect(() => {
    api.get('/options').then((o) => {
      setOptions(o);
      const fy = o.financial_years.find((f: any) => f.is_active) || o.financial_years[0];
      setFilters({ status: '', financial_year_id: String(fy?.id || ''), origin_level: '', q: '' });
      setCForm({ gp_id: isGp ? String(user?.office?.gp_id || '') : String(o.gram_panchayats[0]?.id || ''), financial_year_id: String(fy?.id || ''), title: '', origin_level: isBlock ? 'Block' : 'GP' });
    }).catch((e) => setError(e.message));
  }, []);

  const load = async (f = filters) => {
    setLoading(true); setError('');
    try {
      const q = new URLSearchParams(); if (f.status) q.set('status', f.status); if (f.financial_year_id) q.set('financial_year_id', f.financial_year_id); if (f.origin_level) q.set('origin_level', f.origin_level); if (f.q) q.set('q', f.q);
      const d = await api.get(`/supplementary?${q.toString()}`); setPlans(d.data || []); setSelected([]);
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (options) load(); }, [filters]);

  const loadDetail = async (id: number) => {
    setDetailId(id); setDLoading(true); setRemarks(''); setFile(null); setDocFile(null); setAddOpen(false);
    try { setDetail(await api.get(`/supplementary/${id}`)); } catch (e: any) { toast.error(e.message); setDetailId(null); } finally { setDLoading(false); }
  };
  const refreshAll = async (id?: number) => { await load(); if (id || detailId) { try { setDetail(await api.get(`/supplementary/${id || detailId}`)); } catch { /* ignore */ } } };

  /* ---------- Create plan ---------- */
  const prepCreate = async () => {
    const gpId = isGp ? user?.office?.gp_id : cForm.gp_id;
    if (!gpId || !cForm.financial_year_id) return;
    try {
      const [ab, prof] = await Promise.all([
        api.get(`/supplementary/available-abandoned?gp_id=${gpId}&financial_year_id=${cForm.financial_year_id}`),
        api.get(isGp ? '/gp-profile' : `/gp-profile/${gpId}`),
      ]);
      setAbandonedAvail(ab.data || []); setGpSansads(prof.sansads || []);
    } catch { setAbandonedAvail([]); setGpSansads([]); }
  };
  useEffect(() => { if (createOpen) { setPickedAbandoned([]); setNewItems([]); setNItem(emptyNew); setNewMainItems([]); setAItem(emptyNew); prepCreate(); } }, [createOpen, cForm.gp_id, cForm.financial_year_id]);
  const openCreate = () => {
    const fy = options?.financial_years.find((f: any) => f.is_active) || options?.financial_years[0];
    setCForm({ gp_id: isGp ? String(user?.office?.gp_id || '') : String(options?.gram_panchayats[0]?.id || ''), financial_year_id: filters.financial_year_id || String(fy?.id || ''), title: '', origin_level: isBlock ? 'Block' : 'GP' });
    setCreateOpen(true);
  };
  const gpIdForCreate = (isGp ? user?.office?.gp_id : cForm.gp_id) || '';
  const addNewRow = () => {
    if (!nItem.name.trim() || !nItem.fund_id || !nItem.sansad_id || !nItem.amount) { toast.error('For a new activity, enter name, fund, Sansad and amount.'); return; }
    setNewItems([...newItems, { ...nItem, name: nItem.name.trim(), amount: Number(nItem.amount) }]); setNItem(emptyNew);
  };
  const addMainRow = () => {
    if (!aItem.name.trim() || !aItem.fund_id || !aItem.amount) { toast.error('For a Section A activity, enter name, fund and amount.'); return; }
    setNewMainItems([...newMainItems, { ...aItem, name: aItem.name.trim(), amount: Number(aItem.amount) }]); setAItem(emptyNew);
  };
  const createPlan = async () => {
    if (!gpIdForCreate) { toast.error('Select a Gram Panchayat.'); return; }
    if (!cForm.title.trim()) { toast.error('Plan title is required.'); return; }
    if (pickedAbandoned.length === 0 && newMainItems.length === 0 && newItems.length === 0) { toast.error('Add at least one activity in Section A or Section B.'); return; }
    setCreating(true);
    try {
      const items: any[] = [];
      pickedAbandoned.forEach((aid) => { const ab = abandonedAvail.find((x) => x.activity_id === aid); if (ab) items.push({ item_type: 'Abandoned', activity_id: ab.activity_id, amount: ab.amount }); });
      newMainItems.forEach((it) => items.push({ item_type: 'Abandoned', ...it }));
      newItems.forEach((it) => items.push({ item_type: 'New', ...it }));
      const d = await api.post('/supplementary', { gp_id: Number(gpIdForCreate), financial_year_id: Number(cForm.financial_year_id), title: cForm.title.trim(), origin_level: isSuper ? cForm.origin_level : (isBlock ? 'Block' : 'GP'), items });
      toast.success(d.message || 'Supplementary plan saved as draft.'); setCreateOpen(false); await load(); loadDetail(d.id);
    } catch (e: any) { toast.error(e.message); } finally { setCreating(false); }
  };

  /* ---------- Detail actions ---------- */
  const uploadDoc = async () => {
    if (!docFile) { toast.error('Choose a file to upload.'); return; }
    setBusy(true);
    try { const fd = new FormData(); fd.append('doc_type', docType); fd.append('file', docFile); const d = await api.form(`/supplementary/${detailId}/documents`, fd); toast.success(d.message || 'Document uploaded.'); setDocFile(null); setDetail(await api.get(`/supplementary/${detailId}`)); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const submitPlan = async () => {
    setBusy(true);
    try { const d = await api.post(`/supplementary/${detailId}/submit`, {}); toast.success(d.message); refreshAll(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const sdAction = async (action: 'verify' | 'return') => {
    if (action === 'return' && !remarks.trim()) { toast.error('Add remarks to return the plan.'); return; }
    setBusy(true);
    try { const fd = new FormData(); fd.append('action', action); if (remarks) fd.append('remarks', remarks); if (file) fd.append('document', file); const d = await api.form(`/supplementary/${detailId}/subdivision-action`, fd); toast.success(d.message); refreshAll(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const blockAction = async (action: 'recommend' | 'return') => {
    if (action === 'return' && !remarks.trim()) { toast.error('Add remarks to return the plan.'); return; }
    setBusy(true);
    try { const d = await api.post(`/supplementary/${detailId}/block-action`, { action, remarks: remarks || null }); toast.success(d.message); refreshAll(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const districtAction = async (action: 'approve' | 'return' | 'reject') => {
    if ((action === 'return' || action === 'reject') && !remarks.trim()) { toast.error('Add remarks for this action.'); return; }
    if (action === 'approve' && !approvalDate) { toast.error('Approval date is required.'); return; }
    if (!confirm(action === 'approve' ? 'Give final District approval to this supplementary plan?' : action === 'reject' ? 'Reject this supplementary plan? Abandoned activities will be released.' : 'Return this plan for correction?')) return;
    setBusy(true);
    try { const fd = new FormData(); fd.append('action', action); if (action === 'approve') fd.append('approval_date', approvalDate); if (remarks) fd.append('remarks', remarks); if (file) fd.append('final_approval_document', file); const d = await api.form(`/supplementary/${detailId}/district-action`, fd); toast.success(d.message); refreshAll(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const removeItem = async (itemId: number) => { if (!confirm('Remove this item from the draft supplementary plan?')) return; try { const d = await api.del(`/supplementary/${detailId}/items/${itemId}`); toast.success(d.message); refreshAll(); } catch (e: any) { toast.error(e.message); } };
  const loadAddOptions = async () => {
    try { const gpId = detail?.plan?.gp_id; const [ab, prof] = await Promise.all([api.get(`/supplementary/available-abandoned?gp_id=${gpId}&financial_year_id=${detail.plan.financial_year_id}`), api.get(isGp ? '/gp-profile' : `/gp-profile/${gpId}`)]); setAvailAbandoned(ab.data || []); setGpSansads(prof.sansads || []); }
    catch { setAvailAbandoned([]); }
  };
  const openAddItem = async () => {
    setAddItem(emptyNew); setAAddItem(emptyNew); setAddOpen(true);
    await loadAddOptions();
  };
  const addManualAbandoned = async () => {
    if (!aAddItem.name.trim() || !aAddItem.fund_id || !aAddItem.amount) { toast.error('For Section A, enter name, fund and amount.'); return; }
    setBusy(true);
    try { const d = await api.post(`/supplementary/${detailId}/items`, { item_type: 'Abandoned', ...aAddItem, name: aAddItem.name.trim(), amount: Number(aAddItem.amount) }); toast.success(d.message); setAAddItem(emptyNew); await refreshAll(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const addNewItem = async () => {
    if (!addItem.name.trim() || !addItem.fund_id || !addItem.sansad_id || !addItem.amount) { toast.error('Enter name, fund, Sansad and amount.'); return; }
    setBusy(true);
    try { const d = await api.post(`/supplementary/${detailId}/items`, { item_type: 'New', ...addItem, name: addItem.name.trim(), amount: Number(addItem.amount) }); toast.success(d.message); setAddItem(emptyNew); await refreshAll(); await loadAddOptions(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const addAbandoned = async (activityId: number) => {
    setBusy(true);
    try { const d = await api.post(`/supplementary/${detailId}/items`, { item_type: 'Abandoned', activity_id: activityId }); toast.success(d.message); await refreshAll(); await loadAddOptions(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const templatePdf = async () => { try { await fetchFile(`/supplementary/${detailId}/template-pdf`, { fallbackName: 'Supplementary-Plan.pdf', open: true }); } catch (e: any) { toast.error(e.message); } };
  const docDownload = async (id: number, name?: string) => { try { await fetchFile(`/documents/${id}/download`, { fallbackName: name || 'document.pdf' }); } catch (e: any) { toast.error(e.message); } };

  /* ---------- Bulk approval ---------- */
  const eligibleForBulk = (p: any) => (isDistrict || isSuper) && p.status === 'Recommended by Block';
  const toggle = (id: number) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  const bulkApprove = async () => {
    if (selected.length === 0) { toast.error('Select at least one recommended plan.'); return; }
    setBusy(true);
    try {
      const fd = new FormData(); selected.forEach((id) => fd.append('plan_ids[]', String(id))); fd.append('approval_date', bulkDate); if (bulkRemarks) fd.append('remarks', bulkRemarks); if (bulkFile) fd.append('final_approval_document', bulkFile);
      const d = await api.form('/supplementary/bulk-approve', fd); toast.success(d.message || 'Plans approved.'); setBulkOpen(false); setBulkRemarks(''); setBulkFile(null); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const detailReady = detail && !dLoading;
  const plan = detail?.plan; const docs = detail?.documents || {};
  const editable = plan && ['Draft', 'Returned'].includes(plan.status) && ((plan.origin_level === 'Block' && (isBlock || isSuper)) || (plan.origin_level === 'GP' && (isGp || isSuper)));
  const canUpload = (type: string) => {
    if (!plan) return false;
    if (type === 'template' || type === 'resolution') return plan.origin_level === 'GP' && ['Draft', 'Returned'].includes(plan.status) && (isGp || isSuper);
    if (type === 'recommendation' || type === 'signed_recommendation') { if (isSuper) return !['Approved by District', 'Rejected'].includes(plan.status); return isBlock && ((plan.origin_level === 'Block' && ['Draft', 'Returned'].includes(plan.status)) || (plan.origin_level === 'GP' && plan.status === 'Verified by Sub-Division')); }
    if (type === 'final_approval') return plan.status === 'Recommended by Block' && (isDistrict || isSuper);
    return false;
  };
  const docSlots: { type: string; label: string }[] = plan?.origin_level === 'Block'
    ? [{ type: 'recommendation', label: 'Block recommendation letter' }, { type: 'signed_recommendation', label: 'Signed Block recommendation' }, { type: 'final_approval', label: 'District final approval' }]
    : [{ type: 'template', label: 'Completed plan template' }, { type: 'resolution', label: 'GP resolution' }, { type: 'recommendation', label: 'Block recommendation letter' }, { type: 'signed_recommendation', label: 'Signed Block recommendation' }, { type: 'final_approval', label: 'District final approval' }];
  const uploadableSlots = docSlots.filter((s) => canUpload(s.type));

  return (
    <div>
      <PageHeader title="Supplementary Plans" subtitle="GP → Sub-Division → Block → District workflow for supplementary plans. Block-originated plans go directly to the District. Approved plans are published on the Citizen Portal." icon={<FilePlus2 className="w-5 h-5" />}
        actions={<>{canCreate && <Button onClick={openCreate}><Plus className="w-4 h-4" /> New supplementary plan</Button>}<Button variant="outline" onClick={() => load()}><RefreshCw className="w-4 h-4" /> Refresh</Button></>} />
      {!canCreate && <Alert kind="info" className="mb-4">Your role can review plans forwarded to your office. Only GP Admin and Block Admin (or Super Admin) can create a supplementary plan.</Alert>}
      <Card className="p-4 mb-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Field label="Financial year"><Select value={filters.financial_year_id} onChange={(e) => setFilters({ ...filters, financial_year_id: e.target.value })}><option value="">All years</option>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}{f.is_active ? ' (current)' : ''}</option>)}</Select></Field>
          <Field label="Status"><Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Originating office"><Select value={filters.origin_level} onChange={(e) => setFilters({ ...filters, origin_level: e.target.value })}><option value="">All origins</option><option value="GP">Gram Panchayat</option><option value="Block">Block</option></Select></Field>
          <Field label="Search" className="lg:col-span-2"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" /><Input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Plan number, title or GP" className="pl-9" /></div></Field>
        </div>
        {(isDistrict || isSuper) && selected.length > 0 && (
          <div className="mt-3 rounded-xl border border-gov-200 bg-gov-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-gov-900"><strong>{selected.length}</strong> plan(s) selected for District bulk approval · total new works {money(plans.filter((p) => selected.includes(p.id)).reduce((s, p) => s + Number(p.new_total || 0), 0))}</div>
            <Button size="sm" onClick={() => { setBulkDate(todayISO()); setBulkOpen(true); }}><CheckCircle2 className="w-4 h-4" /> Bulk approve selected</Button>
          </div>
        )}
      </Card>
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between"><div className="text-sm font-bold text-slate-800">Supplementary plans <span className="text-slate-400 font-normal">({plans.length})</span></div>{(isDistrict || isSuper) && plans.some(eligibleForBulk) && <span className="text-[11px] text-slate-500">Select “Recommended by Block” plans for bulk approval</span>}</div>
        {loading ? <Spinner /> : plans.length === 0 ? <EmptyState title="No supplementary plans found" text="Change the filters, or create a new supplementary plan if you are a GP Admin or Block Admin." /> : (
          <div className="table-wrap !border-0 !rounded-none"><table className="table-base">
            <thead><tr>{(isDistrict || isSuper) && <th className="w-8"></th>}<th>Plan</th><th>GP / Block</th><th>Origin / FY</th><th className="text-right">Abandoned</th><th className="text-right">New works</th><th>Status</th><th></th></tr></thead>
            <tbody>{plans.map((p: any) => (
              <tr key={p.id} className={selected.includes(p.id) ? '!bg-gov-50/70' : ''}>
                {(isDistrict || isSuper) && <td>{eligibleForBulk(p) ? <input type="checkbox" aria-label={`Select ${p.plan_number}`} checked={selected.includes(p.id)} onChange={() => toggle(p.id)} className="w-4 h-4 accent-gov-700" /> : <span className="text-slate-300">—</span>}</td>}
                <td className="max-w-[320px]"><button onClick={() => loadDetail(p.id)} className="text-left group"><div className="font-semibold text-[13px] text-slate-900 leading-snug group-hover:text-gov-800">{p.title}</div><div className="text-[11px] text-slate-500 font-mono mt-0.5">{p.plan_number}</div></button></td>
                <td className="text-[12px]">{p.gp_name} GP<div className="text-[11px] text-slate-500">{p.block_name} Block</div></td>
                <td className="text-[12px]"><span className={`text-[10.5px] font-bold px-1.5 py-0.5 rounded ${p.origin_level === 'Block' ? 'bg-saffron-50 text-saffron-800 border border-saffron-200' : 'bg-orange-100 text-slate-700'}`}>{p.origin_level === 'Block' ? 'Block' : 'GP'}</span><div className="text-[11px] text-slate-500 mt-1">{p.fy_name}</div></td>
                <td className="text-right text-[12px] whitespace-nowrap">{Number(p.abandoned_total) > 0 ? money(p.abandoned_total) : '—'}</td>
                <td className="text-right text-[12px] font-semibold whitespace-nowrap">{money(p.new_total)}<div className="text-[10.5px] text-slate-400 font-normal">{p.item_count} item(s)</div></td>
                <td><StatusBadge status={p.status} /></td>
                <td><Button size="xs" variant="outline" onClick={() => loadDetail(p.id)}><Eye className="w-3.5 h-3.5" /> Open</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>

      {/* Create modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New supplementary plan" subtitle="Section A is the main plan: add abandoned activities approved earlier through this portal, or write a new main plan activity. Section B is the supplementary / replacement plan: add one or more new activities. Both sections have an add-activity option. New activities receive unique codes immediately but join the approved plan only after District approval." size="xl"
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button loading={creating} onClick={createPlan}><Send className="w-4 h-4" /> Save draft & open plan</Button></>}>
        <div className="grid md:grid-cols-2 gap-3.5">
          <Field label="Gram Panchayat" required><Select value={isGp ? String(user?.office?.gp_id || '') : cForm.gp_id} onChange={(e) => setCForm({ ...cForm, gp_id: e.target.value })} disabled={isGp}>{options?.gram_panchayats.map((g: any) => <option key={g.id} value={g.id}>{g.name} GP</option>)}</Select></Field>
          <Field label="Financial year" required><Select value={cForm.financial_year_id} onChange={(e) => setCForm({ ...cForm, financial_year_id: e.target.value })}>{options?.financial_years.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
          <Field label="Plan title" required className="md:col-span-2"><Input value={cForm.title} onChange={(e) => setCForm({ ...cForm, title: e.target.value })} placeholder="e.g. Supplementary Plan 2026-27 – Replacement of abandoned culvert work" maxLength={200} /></Field>
          {isSuper && <Field label="Originating office" className="md:col-span-2"><Select value={cForm.origin_level} onChange={(e) => setCForm({ ...cForm, origin_level: e.target.value })}><option value="GP">Gram Panchayat (GP → Sub-Division → Block → District)</option><option value="Block">Block (direct to District; bypasses Sub-Division)</option></Select></Field>}
        </div>
        <div className="mt-5 rounded-xl border border-orange-200 overflow-hidden">
          <div className="bg-red-50 border-b border-red-100 px-4 py-2.5 flex items-center gap-2"><Ban className="w-4 h-4 text-red-700" /><span className="text-sm font-bold text-red-900">Section A · Main plan · Add abandoned or new activity</span><span className="text-[11px] text-red-700 ml-auto">Optional · Added: {pickedAbandoned.length + newMainItems.length}</span></div>
          <div className="px-4 py-2 bg-red-50/40 border-b border-red-100 text-[11px] text-slate-600">Select abandoned activities approved earlier through this portal, or write a new main plan activity below if the work was entered in another fund or another portal.</div>
          {abandonedAvail.length === 0 ? <div className="px-4 py-4 text-xs text-slate-500">No unused abandoned approved activities are available for this GP and financial year. You can still write a new main plan activity below or add new activities in Section B.</div> : (
            <div className="divide-y divide-orange-100">{abandonedAvail.map((a: any) => {
              const picked = pickedAbandoned.includes(a.activity_id);
              return <div key={a.activity_id} className="flex items-start gap-3 px-4 py-3 hover:bg-orange-100/60"><div className="min-w-0 flex-1"><div className="text-[13px] font-semibold text-slate-900">{a.name}</div><div className="text-[11px] text-slate-500 font-mono">{a.activity_code} · {a.fund_name}</div><div className="text-[11px] text-red-700 mt-0.5">Reason: {a.reason}</div></div><div className="flex items-center gap-2 shrink-0"><div className="text-[13px] font-bold text-slate-800 whitespace-nowrap">{money(a.amount)}</div>{picked ? <Button size="xs" variant="outline" onClick={() => setPickedAbandoned(pickedAbandoned.filter((x) => x !== a.activity_id))}><X className="w-3.5 h-3.5" /> Added · Remove</Button> : <Button size="xs" variant="secondary" onClick={() => setPickedAbandoned([...pickedAbandoned, a.activity_id])}><Plus className="w-3.5 h-3.5" /> Add</Button>}</div></div>;
            })}</div>
          )}
          <div className="p-4 border-t border-red-100 bg-red-50/20">
            <div className="text-xs font-bold text-red-900 mb-2">Add a new activity to Section A (main plan)</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <Field label="Activity name" required className="sm:col-span-2 lg:col-span-4"><Input value={aItem.name} onChange={(e) => setAItem({ ...aItem, name: e.target.value })} placeholder="e.g. Construction of drain from Chandan Saha house" /></Field>
              <Field label="Fund" required><Select value={aItem.fund_id} onChange={(e) => setAItem({ ...aItem, fund_id: e.target.value })}><option value="">Select fund</option>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
              <Field label="Sansad"><Select value={aItem.sansad_id} onChange={(e) => setAItem({ ...aItem, sansad_id: e.target.value })}><option value="">Select Sansad</option>{gpSansads.map((s: any) => <option key={s.id} value={s.id}>Sansad {s.number} – {s.name}</option>)}</Select></Field>
              <Field label="Sector"><Select value={aItem.scheme_category} onChange={(e) => setAItem({ ...aItem, scheme_category: e.target.value })}><option value="">Select sector</option>{options?.scheme_categories.map((c: string) => <option key={c}>{c}</option>)}</Select></Field>
              <Field label="Sanctioned amount (₹)" required><Input type="number" min={1} value={aItem.amount} onChange={(e) => setAItem({ ...aItem, amount: e.target.value })} /></Field>
              <Field label="Location" className="sm:col-span-2"><Input value={aItem.location} onChange={(e) => setAItem({ ...aItem, location: e.target.value })} placeholder="Village / landmark" /></Field>
              <Field label="Reason" className="sm:col-span-2"><Input value={aItem.remarks} onChange={(e) => setAItem({ ...aItem, remarks: e.target.value })} placeholder="e.g. Land dispute, local public objection, scheme not in portal" /></Field>
            </div>
            <div className="mt-3 flex justify-end"><Button size="sm" variant="secondary" onClick={addMainRow}><Plus className="w-3.5 h-3.5" /> Add this activity to Section A</Button></div>
            {newMainItems.length > 0 && <div className="mt-3 divide-y divide-orange-100 border border-orange-200 rounded-lg bg-orange-100">{newMainItems.map((it, i) => <div key={i} className="px-3 py-2.5 flex items-center justify-between gap-2"><div className="min-w-0"><div className="text-[13px] font-semibold text-slate-800">{it.name}</div><div className="text-[11px] text-slate-500">{options?.funds.find((f: any) => Number(f.id) === Number(it.fund_id))?.name}{it.scheme_category ? ` · ${it.scheme_category}` : ''}{it.remarks ? ` · ${it.remarks}` : ''}</div></div><div className="flex items-center gap-2 shrink-0"><span className="text-[13px] font-bold">{money(it.amount)}</span><button onClick={() => setNewMainItems(newMainItems.filter((_, x) => x !== i))} className="p-1 text-slate-400 hover:text-red-600" title="Remove row"><Trash2 className="w-4 h-4" /></button></div></div>)}</div>}
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-orange-200 overflow-hidden">
          <div className="bg-gov-50 border-b border-gov-100 px-4 py-2.5 flex items-center gap-2"><Plus className="w-4 h-4 text-gov-800" /><span className="text-sm font-bold text-gov-900">Section B · Supplementary / replacement plan · Add new activities</span><span className="text-[11px] text-gov-700 ml-auto">Added: {newItems.length} · {money(newItems.reduce((s, it) => s + Number(it.amount || 0), 0))}</span></div><div className="px-4 py-2 bg-gov-50/40 border-b border-gov-100 text-[11px] text-slate-600">Write any new or replacement scheme here, including a scheme entered in another fund or another portal. This is the Section B list of the Annexure B template.</div>
          <div className="p-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <Field label="New activity name" required className="sm:col-span-2 lg:col-span-4"><Input value={nItem.name} onChange={(e) => setNItem({ ...nItem, name: e.target.value })} placeholder="e.g. Construction of RCC culvert at Sansad III" /></Field>
              <Field label="Fund" required><Select value={nItem.fund_id} onChange={(e) => setNItem({ ...nItem, fund_id: e.target.value })}><option value="">Select fund</option>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
              <Field label="Sansad" required><Select value={nItem.sansad_id} onChange={(e) => setNItem({ ...nItem, sansad_id: e.target.value })}><option value="">Select Sansad</option>{gpSansads.map((s: any) => <option key={s.id} value={s.id}>Sansad {s.number} – {s.name}</option>)}</Select></Field>
              <Field label="Sector"><Select value={nItem.scheme_category} onChange={(e) => setNItem({ ...nItem, scheme_category: e.target.value })}><option value="">Select sector</option>{options?.scheme_categories.map((c: string) => <option key={c}>{c}</option>)}</Select></Field>
              <Field label="Estimated amount (₹)" required><Input type="number" min={1} value={nItem.amount} onChange={(e) => setNItem({ ...nItem, amount: e.target.value })} /></Field>
              <Field label="Location" className="sm:col-span-2"><Input value={nItem.location} onChange={(e) => setNItem({ ...nItem, location: e.target.value })} placeholder="Village / landmark" /></Field>
              <Field label="Description" className="sm:col-span-2"><Input value={nItem.description} onChange={(e) => setNItem({ ...nItem, description: e.target.value })} placeholder="Scope and justification" /></Field>
              <Field label="Reason for supplementary plan" className="sm:col-span-2 lg:col-span-4"><Input value={nItem.remarks} onChange={(e) => setNItem({ ...nItem, remarks: e.target.value })} placeholder="e.g. Land dispute, local public objection, damage after monsoon" /></Field>
            </div>
            <div className="mt-3 flex justify-end"><Button size="sm" variant="secondary" onClick={addNewRow}><Plus className="w-3.5 h-3.5" /> Add this activity to the list</Button></div>
            {newItems.length > 0 && <div className="mt-3 divide-y divide-orange-100 border border-orange-200 rounded-lg">{newItems.map((it, i) => <div key={i} className="px-3 py-2.5 flex items-center justify-between gap-2"><div className="min-w-0"><div className="text-[13px] font-semibold text-slate-800">{it.name}</div><div className="text-[11px] text-slate-500">{options?.funds.find((f: any) => Number(f.id) === Number(it.fund_id))?.name} · {gpSansads.find((s: any) => Number(s.id) === Number(it.sansad_id))?.name} {it.scheme_category ? `· ${it.scheme_category}` : ''}</div></div><div className="flex items-center gap-2 shrink-0"><span className="text-[13px] font-bold">{money(it.amount)}</span><button onClick={() => setNewItems(newItems.filter((_, x) => x !== i))} className="p-1 text-slate-400 hover:text-red-600" title="Remove row"><Trash2 className="w-4 h-4" /></button></div></div>)}</div>}
          </div>
        </div>
      </Modal>

      {/* Detail modal */}
      {(detailId || dLoading) && (
        <Modal open={!!detailId} onClose={() => { setDetailId(null); setDetail(null); }} title={plan ? plan.title : 'Supplementary plan'} subtitle={plan ? `${plan.plan_number} · ${plan.gp_name} Gram Panchayat · ${plan.fy_name}` : ''} size="2xl"
          footer={<div className="flex flex-wrap gap-2 w-full justify-between items-center"><div className="flex gap-2"><Button variant="outline" onClick={() => { setDetailId(null); setDetail(null); }}><ArrowLeft className="w-4 h-4" /> Back to list</Button><Button variant="secondary" onClick={templatePdf}><Download className="w-4 h-4" /> Template PDF</Button></div>{detailReady && plan.status === 'Recommended by Block' && (isDistrict || isSuper) && <span className="text-[11px] text-slate-500">Awaiting District final approval</span>}</div>}>
          {dLoading || !detailReady ? <Spinner /> : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={plan.status} /><span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${plan.origin_level === 'Block' ? 'bg-saffron-50 text-saffron-800 border-saffron-200' : 'bg-orange-100 text-slate-700 border-orange-200'}`}>{plan.origin_level === 'Block' ? 'Block-originated · Sub-Division step bypassed' : 'GP-originated'}</span><span className="text-[11px] text-slate-500">Current level: <strong>{plan.current_level}</strong></span>{plan.approval_date && <span className="text-[11px] text-orange-700 font-semibold">Approved on {fmtDate(plan.approval_date)}</span>}</div>
              {plan.status === 'Submitted to Sub-Division' && <Alert kind="info">Awaiting Sub-Division verification. Sub-Division Admin must verify and forward it to the Block.</Alert>}
              {plan.status === 'Verified by Sub-Division' && plan.origin_level === 'GP' && <Alert kind="info">Verified by Sub-Division. The Block must upload the recommendation letter and signed recommendation, then recommend it to the District.</Alert>}
              {plan.status === 'Recommended by Block' && <Alert kind="info">Recommended by Block. The District Admin must give final approval (individually or by bulk approval).</Alert>}
              {plan.status === 'Returned' && <Alert kind="warn">This plan was returned for correction. Remarks are recorded in the timeline below. The originating office can edit and resubmit it.</Alert>}
              {plan.status === 'Rejected' && <Alert kind="error">This plan was rejected by the District. Abandoned activities have been released for a future supplementary plan.</Alert>}

              <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-4">
                <div className="space-y-3">
                  <div className="rounded-xl border border-orange-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-orange-100/60 border-b border-orange-100 text-sm font-bold text-slate-800">Plan items ({detail.items.length})</div>
                    {detail.items.length === 0 ? <div className="px-4 py-4 text-xs text-slate-500">No items in this plan.</div> : (
                      <table className="table-base"><thead><tr><th>Type</th><th>Activity</th><th>Fund</th><th className="text-right">Amount</th>{editable && <th></th>}</tr></thead><tbody>{detail.items.map((it: any) => (
                        <tr key={it.id}><td><span className={`text-[10.5px] font-bold px-1.5 py-0.5 rounded-full ${it.item_type === 'Abandoned' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-gov-50 text-gov-800 border border-gov-200'}`}>{it.item_type}</span></td><td><div className="font-semibold text-[13px] text-slate-900">{it.name || 'Abandoned activity'}</div><div className="text-[11px] text-slate-500 font-mono">{it.activity_code || ''}</div>{it.abandoned_reason && <div className="text-[11px] text-red-600 mt-0.5">Reason: {it.abandoned_reason}</div>}{it.description && <div className="text-[11px] text-slate-500 mt-0.5">{it.description}</div>}</td><td className="text-[12px]">{it.fund_name || '—'}{it.sansad_number ? <div className="text-[11px] text-slate-500">Sansad {it.sansad_number}</div> : null}</td><td className="text-right text-[13px] font-semibold whitespace-nowrap">{money(it.amount)}</td>{editable && <td><button onClick={() => removeItem(it.id)} className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50" title="Remove item"><Trash2 className="w-3.5 h-3.5" /></button></td>}</tr>
                      ))}</tbody></table>
                    )}
                    <div className="px-4 py-2.5 bg-orange-100/60 border-t border-orange-200 flex flex-wrap gap-x-6 gap-y-1 justify-end text-xs"><span>Abandoned: <strong className="text-red-700">{money(plan.abandoned_total)}</strong></span><span>New works: <strong className="text-gov-900">{money(plan.new_total)}</strong></span><span>Total: <strong>{money(detail.items.reduce((s: number, it: any) => s + Number(it.amount || 0), 0))}</strong></span></div>
                  </div>
                  {editable && <div><Button size="sm" variant="secondary" onClick={openAddItem}><Plus className="w-3.5 h-3.5" /> Add item to plan</Button></div>}
                  {plan.approval_remarks && <div className="rounded-xl bg-orange-100/60 border border-orange-200 p-3 text-[12px]"><span className="font-semibold text-slate-700">Approval remarks: </span>{plan.approval_remarks}</div>}
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl border border-orange-200 p-4">
                    <h4 className="font-bold text-slate-900 text-sm mb-2">Documents</h4>
                    <div className="space-y-2">{docSlots.map((slot) => {
                      const existing = docs[slot.type];
                      return <div key={slot.type} className="flex items-center justify-between gap-2 text-[12px]"><div className="flex items-center gap-1.5 min-w-0"><Paperclip className={`w-3.5 h-3.5 shrink-0 ${existing ? 'text-orange-600' : 'text-slate-300'}`} /><span className={existing ? 'text-slate-800 font-medium truncate' : 'text-slate-400'}>{existing ? `${slot.label}: ${existing.original_name}` : `${slot.label}: not uploaded`}</span></div>{existing && <button onClick={() => docDownload(existing.id, existing.original_name)} className="p-1 text-gov-800 hover:bg-gov-50 rounded shrink-0" title="Download"><Download className="w-4 h-4" /></button>}</div>;
                    })}</div>
                    {uploadableSlots.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-orange-100 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Upload / replace document</div>
                        <Select value={docType} onChange={(e) => setDocType(e.target.value)} className="!text-xs !py-1.5">{uploadableSlots.map((s) => <option key={s.type} value={s.type}>{s.label}</option>)}</Select>
                        <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="block w-full text-[11px] text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-gov-50 file:text-gov-800" />
                        <Button size="xs" onClick={uploadDoc} loading={busy} disabled={!docFile}><Upload className="w-3 h-3" /> Upload document</Button>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-orange-200 p-4">
                    <h4 className="font-bold text-slate-900 text-sm mb-2 flex items-center gap-1.5"><Clock className="w-4 h-4 text-gov-700" /> Approval history</h4>
                    <ol className="relative border-l border-orange-200 ml-1.5 space-y-3 mt-2">{detail.approvals.map((a: any) => <li key={a.id} className="ml-3"><span className="absolute -left-[5px] w-2.5 h-2.5 rounded-full bg-gov-700 border-2 border-white" /><div className="text-[12px] font-semibold text-slate-800">{a.level} · {a.action}</div><div className="text-[11px] text-slate-500">{fmtDateTime(a.acted_at)}{a.acted_by_name ? ` · ${a.acted_by_name}` : ''}</div>{a.remarks && <div className="text-[11px] text-slate-600 mt-0.5">{a.remarks}</div>}{a.document_id && <button onClick={() => docDownload(a.document_id, a.document_name)} className="text-[11px] font-semibold text-gov-800 hover:underline">Download document</button>}</li>)}</ol>
                  </div>
                </div>
              </div>

              {/* Workflow action panel */}
              {((editable && ['Draft', 'Returned'].includes(plan.status)) || (isGp || isSuper) || (isBlock || isSuper) || (isSD || isSuper) || (isDistrict || isSuper)) && plan.status !== 'Approved by District' && plan.status !== 'Rejected' && (
                <div className="rounded-xl border border-gov-200 bg-gov-50/50 p-4">
                  <h4 className="font-bold text-gov-950 text-sm">Workflow action</h4>
                  {editable && plan.origin_level === 'GP' && (
                    <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><p className="text-[12px] text-slate-600 leading-relaxed">{plan.origin_level === 'GP' ? 'Upload the completed plan template and the GP resolution, then submit to the Sub-Division.' : ''}</p><Button loading={busy} onClick={submitPlan}><Send className="w-4 h-4" /> Submit to Sub-Division</Button></div>
                  )}
                  {editable && plan.origin_level === 'Block' && (
                    <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><p className="text-[12px] text-slate-600 leading-relaxed">Upload the recommendation letter and signed recommendation, then submit directly to the District. The Sub-Division verification step is bypassed.</p><Button loading={busy} onClick={submitPlan}><Send className="w-4 h-4" /> Submit directly to District</Button></div>
                  )}
                  {plan.origin_level === 'GP' && plan.status === 'Submitted to Sub-Division' && (isSD || isSuper) && (
                    <div className="mt-3 space-y-2.5"><Field label="Remarks"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Verification remarks (required when returning)" /></Field><Field label="Verification note document (optional)"><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-orange-100 file:text-gov-800" /></Field><div className="flex flex-wrap gap-2"><Button loading={busy} onClick={() => sdAction('verify')}><CheckCircle2 className="w-4 h-4" /> Verify & forward to Block</Button><Button variant="danger" loading={busy} onClick={() => sdAction('return')}>Return to GP</Button></div></div>
                  )}
                  {plan.origin_level === 'GP' && plan.status === 'Verified by Sub-Division' && (isBlock || isSuper) && (
                    <div className="mt-3 space-y-2.5"><Alert kind="warn">Upload both Block recommendation documents in the Documents panel before recommending.</Alert><Field label="Remarks"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="BDO recommendation remarks (required when returning)" /></Field><div className="flex flex-wrap gap-2"><Button loading={busy} onClick={() => blockAction('recommend')}><CheckCircle2 className="w-4 h-4" /> Recommend to District</Button><Button variant="danger" loading={busy} onClick={() => blockAction('return')}>Return to GP</Button></div></div>
                  )}
                  {plan.status === 'Recommended by Block' && (isDistrict || isSuper) && (
                    <div className="mt-3 space-y-2.5"><div className="grid sm:grid-cols-2 gap-3"><Field label="Approval date"><Input type="date" max={todayISO()} value={approvalDate} onChange={(e) => setApprovalDate(e.target.value)} /></Field><Field label="Final approval document" hint="PDF/JPG/PNG, max 10 MB. Required unless a document is already uploaded."><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-orange-100 file:text-gov-800" /></Field></div><Field label="Remarks"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks (required for return or rejection)" /></Field><div className="flex flex-wrap gap-2"><Button loading={busy} onClick={() => districtAction('approve')}><CheckCircle2 className="w-4 h-4" /> Give final approval</Button><Button variant="saffron" loading={busy} onClick={() => districtAction('return')}>Return for correction</Button><Button variant="danger" loading={busy} onClick={() => districtAction('reject')}>Reject plan</Button></div></div>
                  )}
                  {!(editable && plan.origin_level === 'GP' && (isGp || isSuper)) && !(editable && plan.origin_level === 'Block' && (isBlock || isSuper)) && !(plan.status === 'Submitted to Sub-Division' && (isSD || isSuper) && plan.origin_level === 'GP') && !(plan.status === 'Verified by Sub-Division' && (isBlock || isSuper) && plan.origin_level === 'GP') && !(plan.status === 'Recommended by Block' && (isDistrict || isSuper)) && <p className="text-[12px] text-slate-500 mt-1.5">No action is available for your role at this stage.</p>}
                </div>
              )}
            </div>
          )}
        </Modal>
      )}

      {/* Add item sub-modal (nested) */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add item to draft plan" subtitle="Section A (main plan): select abandoned activities or write a new activity. Section B (supplementary / replacement plan): add new or replacement activities, including schemes entered in another fund or portal. Both options stay available until you close this window." size="lg" footer={<><Button variant="outline" onClick={() => setAddOpen(false)}>Done</Button><Button loading={busy} onClick={addNewItem}><Plus className="w-4 h-4" /> Add new activity to Section B</Button></>}>
        <div className="space-y-4">
          <div className="rounded-xl border border-red-200 overflow-hidden"><div className="bg-red-50 px-3 py-2 text-xs font-bold text-red-900">Section A · Main plan · Add an abandoned or new activity</div>{availAbandoned.length === 0 ? <div className="px-3 py-3 text-xs text-slate-500 border-t border-red-100">No unused abandoned approved activities are available for this GP and financial year. You can still add a new main plan activity below or add new activities in Section B.</div> : availAbandoned.map((a: any) => <div key={a.activity_id} className="px-3 py-2 flex items-center justify-between gap-2 border-t border-red-100"><div className="min-w-0"><div className="text-[12.5px] font-semibold text-slate-800">{a.name}</div><div className="text-[11px] text-slate-500 font-mono">{a.activity_code} · {money(a.amount)}</div></div><Button size="xs" variant="outline" loading={busy} onClick={() => addAbandoned(a.activity_id)}>Add</Button></div>)}
            <div className="p-3 border-t border-red-100 bg-red-50/20">
              <div className="text-[11px] font-bold text-red-900 mb-2">Add a new activity to Section A (main plan)</div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <Field label="Activity name" required className="sm:col-span-2"><Input value={aAddItem.name} onChange={(e) => setAAddItem({ ...aAddItem, name: e.target.value })} /></Field>
                <Field label="Fund" required><Select value={aAddItem.fund_id} onChange={(e) => setAAddItem({ ...aAddItem, fund_id: e.target.value })}><option value="">Select fund</option>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
                <Field label="Sansad"><Select value={aAddItem.sansad_id} onChange={(e) => setAAddItem({ ...aAddItem, sansad_id: e.target.value })}><option value="">Select Sansad</option>{gpSansads.map((s: any) => <option key={s.id} value={s.id}>Sansad {s.number} – {s.name}</option>)}</Select></Field>
                <Field label="Sector"><Select value={aAddItem.scheme_category} onChange={(e) => setAAddItem({ ...aAddItem, scheme_category: e.target.value })}><option value="">Select sector</option>{options?.scheme_categories.map((c: string) => <option key={c}>{c}</option>)}</Select></Field>
                <Field label="Amount (₹)" required><Input type="number" min={1} value={aAddItem.amount} onChange={(e) => setAAddItem({ ...aAddItem, amount: e.target.value })} /></Field>
                <Field label="Reason" className="sm:col-span-2"><Input value={aAddItem.remarks} onChange={(e) => setAAddItem({ ...aAddItem, remarks: e.target.value })} placeholder="e.g. Land dispute, local public objection, scheme not in portal" /></Field>
              </div>
              <div className="mt-2 flex justify-end"><Button size="xs" variant="secondary" loading={busy} onClick={addManualAbandoned}><Plus className="w-3.5 h-3.5" /> Add activity to Section A</Button></div>
            </div>
          </div>
          <div className="rounded-xl border border-gov-200 p-3"><div className="text-xs font-bold text-gov-900 mb-2">Section B · Supplementary / replacement plan · Add a new activity</div><div className="grid sm:grid-cols-2 gap-2.5"><Field label="Activity name" required className="sm:col-span-2"><Input value={addItem.name} onChange={(e) => setAddItem({ ...addItem, name: e.target.value })} /></Field><Field label="Fund" required><Select value={addItem.fund_id} onChange={(e) => setAddItem({ ...addItem, fund_id: e.target.value })}><option value="">Select fund</option>{options?.funds.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field><Field label="Sansad" required><Select value={addItem.sansad_id} onChange={(e) => setAddItem({ ...addItem, sansad_id: e.target.value })}><option value="">Select Sansad</option>{gpSansads.map((s: any) => <option key={s.id} value={s.id}>Sansad {s.number} – {s.name}</option>)}</Select></Field><Field label="Sector"><Select value={addItem.scheme_category} onChange={(e) => setAddItem({ ...addItem, scheme_category: e.target.value })}><option value="">Select sector</option>{options?.scheme_categories.map((c: string) => <option key={c}>{c}</option>)}</Select></Field><Field label="Amount (₹)" required><Input type="number" min={1} value={addItem.amount} onChange={(e) => setAddItem({ ...addItem, amount: e.target.value })} /></Field><Field label="Location" className="sm:col-span-2"><Input value={addItem.location} onChange={(e) => setAddItem({ ...addItem, location: e.target.value })} /></Field><Field label="Reason for supplementary plan" className="sm:col-span-2"><Input value={addItem.remarks} onChange={(e) => setAddItem({ ...addItem, remarks: e.target.value })} placeholder="e.g. Land dispute, local public objection, damage after monsoon" /></Field></div></div>
        </div>
      </Modal>

      {/* Bulk approval modal */}
      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title="District bulk approval of supplementary plans" subtitle={`${selected.length} plan(s) selected · total new works ${money(plans.filter((p) => selected.includes(p.id)).reduce((s, p) => s + Number(p.new_total || 0), 0))}`} size="md"
        footer={<><Button variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button><Button loading={busy} onClick={bulkApprove}><CheckCircle2 className="w-4 h-4" /> Approve selected plans</Button></>}>
        <Alert kind="info" className="mb-3">All selected plans receive the same approval date and a common District bulk approval order (PDF) generated automatically. New activities become Plan Approved. Abandoned activities stay abandoned and are never reused.</Alert>
        <div className="space-y-3"><Field label="Approval date" required><Input type="date" max={todayISO()} value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} /></Field><Field label="Remarks"><Textarea rows={2} value={bulkRemarks} onChange={(e) => setBulkRemarks(e.target.value)} placeholder="Optional remarks for all selected plans" /></Field><Field label="Signed approval order (optional)" hint="If not uploaded, the system-generated bulk approval order PDF is used."><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setBulkFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gov-50 file:text-gov-800" /></Field></div>
      </Modal>
    </div>
  );
}

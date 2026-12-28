import { useEffect, useState } from 'react';
import { api, money } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { canSetThresholds } from '../lib/roles';
import { useToast, Alert, Button, Card, Field, Input, PageHeader, Select, Spinner, KeyValue } from '../components/ui';
import { Settings, Save, ShieldCheck, IndianRupee, MapPin, RefreshCw, Info } from 'lucide-react';

export default function SettingsPage() {
  const { user } = useAuth(); const toast = useToast();
  const canEdit = canSetThresholds(user?.role);
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState({ below_policy: 'GP Level (self-inspection)', middle_from: '200000', middle_to: '350000', high_authority: 'Joint Block and Sub-Division', geo_fence_meters: '500' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try { const d = await api.get('/settings'); setData(d); const t = d.inspection_thresholds || {}; setForm({ below_policy: t.below_policy || 'GP Level (self-inspection)', middle_from: String(t.middle_from ?? 200000), middle_to: String(t.middle_to ?? 350000), high_authority: t.high_authority || 'Joint Block and Sub-Division', geo_fence_meters: String(d.geo_fence_meters ?? 500) }); }
    catch (e: any) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!form.middle_from || Number(form.middle_from) < 1) { toast.error('Enter a valid lower threshold.'); return; }
    if (!form.middle_to || Number(form.middle_to) <= Number(form.middle_from)) { toast.error('Upper threshold must be greater than the lower threshold.'); return; }
    if (Number(form.geo_fence_meters) < 50 || Number(form.geo_fence_meters) > 5000) { toast.error('Geo-fence must be between 50 and 5000 metres.'); return; }
    if (!confirm('Update inspection thresholds and boundary rules? New inspection requests will use the new rules. Existing requests keep the rule applied when they were created.')) return;
    setSaving(true);
    try { const d = await api.put('/settings', { below_policy: form.below_policy, middle_from: Number(form.middle_from), middle_to: Number(form.middle_to), high_authority: form.high_authority, geo_fence_meters: Number(form.geo_fence_meters) }); toast.success(d.message || 'Settings updated.'); await load(); }
    catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };

  const t = data?.inspection_thresholds || {};
  return (
    <div>
      <PageHeader title="Settings" subtitle="Inspection thresholds and geo-fence boundary rules. Only the State Admin or Super Admin can change these values; the backend applies them to every new inspection request." icon={<Settings className="w-5 h-5" />} actions={<Button variant="outline" onClick={load}><RefreshCw className="w-4 h-4" /> Refresh</Button>} />
      {error && <Alert kind="error" className="mb-4">{error}</Alert>}
      {!canEdit && <Alert kind="warn" className="mb-4">You can view these settings, but only a State Admin or Super Admin can change them.</Alert>}
      {loading || !data ? <Spinner /> : (
        <div className="grid xl:grid-cols-[1fr_0.95fr] gap-5">
          <Card className="p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2"><IndianRupee className="w-4 h-4 text-gov-700" /> Inspection amount thresholds</h2>
            <p className="text-xs text-slate-500 mt-1">The inspection type for a new request is chosen from the estimated amount of the activity.</p>
            <div className="space-y-3.5 mt-5">
              <Field label="Below first threshold" hint="Policy applied when estimated amount is less than the lower threshold."><Select value={form.below_policy} onChange={(e) => setForm({ ...form, below_policy: e.target.value })} disabled={!canEdit}><option>GP Level (self-inspection)</option><option>Sub-Division</option><option>Joint Block and Sub-Division</option><option>No inspection</option></Select></Field>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Lower threshold (₹)" required hint="Default ₹2,00,000."><Input type="number" min={1} value={form.middle_from} onChange={(e) => setForm({ ...form, middle_from: e.target.value })} disabled={!canEdit} /></Field>
                <Field label="Upper threshold (₹)" required hint="Default ₹3,50,000. Above this, the high authority applies."><Input type="number" min={1} value={form.middle_to} onChange={(e) => setForm({ ...form, middle_to: e.target.value })} disabled={!canEdit} /></Field>
              </div>
              <Field label="Authority between lower and upper threshold" hint="Fixed by policy to Sub-Division."><Input value="Sub-Division" disabled /></Field>
              <Field label="Authority above upper threshold"><Select value={form.high_authority} onChange={(e) => setForm({ ...form, high_authority: e.target.value })} disabled={!canEdit}><option>Joint Block and Sub-Division</option><option>Sub-Division</option><option>District Level</option><option>State Level</option></Select></Field>
              <Field label="Geo-fence radius (metres)" hint="Maximum distance between the captured photo GPS point and the worksite coordinates. Allowed range: 50 to 5000 metres."><Input type="number" min={50} max={5000} value={form.geo_fence_meters} onChange={(e) => setForm({ ...form, geo_fence_meters: e.target.value })} disabled={!canEdit} /></Field>
              {canEdit && <div className="flex justify-end pt-1"><Button loading={saving} onClick={save}><Save className="w-4 h-4" /> Save settings</Button></div>}
            </div>
          </Card>
          <div className="space-y-4">
            <Card className="p-5">
              <h2 className="font-bold text-slate-900 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-gov-700" /> Currently active rules</h2>
              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">Below {money(t.middle_from)}</div><div className="font-bold text-slate-900 mt-1">{t.below_policy}</div><div className="text-[11px] text-slate-600 mt-1">{t.below_policy === 'No inspection' ? 'Inspection is waived and the activity moves directly to Inspection Completed.' : t.below_policy === 'GP Level (self-inspection)' ? 'A GP-level inspection request is generated and must be reviewed by a Block or higher authority.' : 'Request is generated with the configured authority.'}</div></div>
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-4"><div className="text-[11px] font-bold uppercase tracking-wide text-sky-800">{money(t.middle_from)} to {money(t.middle_to)}</div><div className="font-bold text-slate-900 mt-1">{t.middle_authority || 'Sub-Division'} inspection</div><div className="text-[11px] text-slate-600 mt-1">A Sub-Division inspection officer is assigned and the report is reviewed by Sub-Division authority or higher.</div></div>
                <div className="rounded-xl border border-gov-200 bg-gov-50 p-4"><div className="text-[11px] font-bold uppercase tracking-wide text-gov-800">Above {money(t.middle_to)}</div><div className="font-bold text-slate-900 mt-1">{t.high_authority || 'Joint Block and Sub-Division'} inspection</div><div className="text-[11px] text-slate-600 mt-1">{t.high_authority === 'Joint Block and Sub-Division' ? 'Requires at least two officers: one with Block jurisdiction and one with Sub-Division jurisdiction over the GP.' : 'Request is generated with the configured authority.'}</div></div>
              </div>
            </Card>
            <Card className="p-5">
              <h2 className="font-bold text-slate-900 flex items-center gap-2"><MapPin className="w-4 h-4 text-gov-700" /> Geo-tagging boundary rule</h2>
              <div className="mt-3 grid sm:grid-cols-2 gap-4"><KeyValue label="Geo-fence radius"><span className="font-bold text-gov-900">{data.geo_fence_meters} metres</span></KeyValue><KeyValue label="Maximum GPS accuracy">100 metres</KeyValue><KeyValue label="Capture time window">Not older than 7 days; not in the future</KeyValue><KeyValue label="Image limit">Maximum 6 MB per image; JPEG, PNG or WebP</KeyValue></div>
              <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">GeoTrack uploads are checked on the server: worksite geo-fence distance, GPS accuracy, capture timestamp, stage order (Before → Ongoing → Completed), duplicate client UUID (safe retry), and real image validation. Only valid photographs are accepted.</p>
            </Card>
            <Card className="p-5">
              <h2 className="font-bold text-slate-900 flex items-center gap-2"><Info className="w-4 h-4 text-gov-700" /> Application information</h2>
              <div className="mt-3 grid sm:grid-cols-2 gap-4"><KeyValue label="Application">{data.meta?.app_name || 'GP-SMMS'}</KeyValue><KeyValue label="Version">{data.meta?.version || '1.0.0'}</KeyValue><KeyValue label="State">{data.meta?.state || 'West Bengal'}</KeyValue><KeyValue label="Department">{data.meta?.department || 'Panchayats and Rural Development Department'}</KeyValue></div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

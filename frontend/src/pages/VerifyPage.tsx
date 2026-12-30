import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fmtDate } from '../lib/api';
import { Card, Spinner } from '../components/ui';
import { BadgeCheck, ShieldAlert, ArrowLeft } from 'lucide-react';

export default function VerifyPage() {
  const { id } = useParams();
  const [state, setState] = useState<{ loading: boolean; data?: any; error?: string }>({ loading: true });
  useEffect(() => {
    api.public(`/public/verify/${encodeURIComponent(id || '')}`).then((d) => setState({ loading: false, data: d })).catch((e) => setState({ loading: false, error: e.message }));
  }, [id]);
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <Link to="/portal" className="inline-flex items-center gap-1.5 text-sm font-semibold text-gov-800 hover:text-gov-600"><ArrowLeft className="w-4 h-4" /> Back to Citizen Portal</Link>
      <Card className="mt-5 p-6 sm:p-8">
        {state.loading ? <Spinner label="Verifying report…" /> : state.data?.valid ? (
          <div>
            <div className="flex items-center gap-3"><div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-700 flex items-center justify-center"><BadgeCheck className="w-7 h-7" /></div><div><h1 className="text-2xl font-bold text-slate-900">Report verified</h1><p className="text-sm text-slate-500">This verification ID was issued by GP-SMMS.</p></div></div>
            <div className="mt-6 rounded-xl border border-orange-200 divide-y divide-orange-100">
              {[['Report title', state.data.report.title], ['Report type', state.data.report.report_type.replace(/_/g, ' ')], ['Gram Panchayat', state.data.report.gp_name], ['Financial year', state.data.report.fy_name || 'All years'], ['Verification ID', state.data.report.verification_id], ['Published on', fmtDate(state.data.report.published_at)]].map(([k, v]) => (
                <div key={k} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-1"><div className="text-xs font-semibold uppercase tracking-wide text-slate-500 sm:w-48">{k}</div><div className="text-sm font-semibold text-slate-900 break-all">{v || '—'}</div></div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center py-6"><div className="w-12 h-12 mx-auto rounded-2xl bg-red-100 text-red-700 flex items-center justify-center"><ShieldAlert className="w-7 h-7" /></div><h1 className="text-2xl font-bold text-slate-900 mt-4">Report not verified</h1><p className="text-sm text-slate-500 mt-2">{state.error || 'No report was issued with this verification ID.'}</p><p className="text-xs text-slate-400 mt-1">Check the verification ID printed on the report or scan its QR code again.</p></div>
        )}
      </Card>
    </div>
  );
}

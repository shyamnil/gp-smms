import { createContext, useContext, useState, ReactNode, useEffect, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { X, CheckCircle2, AlertTriangle, Info, Loader2, Inbox } from 'lucide-react';

/* ---------------- Toasts ---------------- */
type Toast = { id: number; kind: 'success' | 'error' | 'info'; text: string };
const ToastCtx = createContext<{ push: (kind: Toast['kind'], text: string) => void; success: (t: string) => void; error: (t: string) => void; info: (t: string) => void }>(null as any);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = (kind: Toast['kind'], text: string) => { const id = Date.now() + Math.random(); setItems((p) => [...p, { id, kind, text }]); setTimeout(() => setItems((p) => p.filter((t) => t.id !== id)), 5200); };
  return (
    <ToastCtx.Provider value={{ push, success: (t) => push('success', t), error: (t) => push('error', t), info: (t) => push('info', t) }}>
      {children}
      <div className="fixed z-[100] right-4 top-4 space-y-2 w-[min(92vw,380px)] no-print">
        {items.map((t) => (
          <div key={t.id} className={`flex gap-2.5 items-start rounded-xl border px-4 py-3 text-sm shadow-lift bg-orange-100 ${t.kind === 'success' ? 'border-orange-300 text-orange-900' : t.kind === 'error' ? 'border-red-200 text-red-900' : 'border-sky-200 text-sky-900'}`}>
            {t.kind === 'success' ? <CheckCircle2 className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" /> : t.kind === 'error' ? <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" /> : <Info className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />}
            <span className="leading-snug">{t.text}</span>
            <button className="ml-auto text-slate-400 hover:text-slate-700" onClick={() => setItems((p) => p.filter((x) => x.id !== t.id))}><X className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------------- Buttons ---------------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'saffron'; size?: 'xs' | 'sm' | 'md'; loading?: boolean };
export function Button({ variant = 'primary', size = 'md', loading, className = '', children, disabled, ...rest }: BtnProps) {
  const base = 'inline-flex items-center justify-center gap-1.5 font-semibold rounded-lg transition focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';
  const variants = {
    primary: 'bg-gov-800 text-white hover:bg-gov-700 focus:ring-gov-600 shadow-sm',
    secondary: 'bg-gov-50 text-gov-900 border border-gov-200 hover:bg-gov-100 focus:ring-gov-500',
    outline: 'border border-orange-300 bg-orange-50 text-slate-700 hover:bg-orange-100 focus:ring-orange-300',
    ghost: 'text-slate-600 hover:bg-orange-100 focus:ring-slate-300',
    danger: 'bg-red-600 text-white hover:bg-red-700 focus:ring-red-500',
    saffron: 'bg-saffron-700 text-white hover:bg-saffron-800 focus:ring-saffron-600',
  };
  const sizes = { xs: 'text-[11px] px-2 py-1', sm: 'text-xs px-2.5 py-1.5', md: 'text-sm px-3.5 py-2' };
  return <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} disabled={disabled || loading} {...rest}>{loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}{children}</button>;
}

/* ---------------- Cards / layout ---------------- */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) { return <div className={`card ${className}`}>{children}</div>; }
export function PageHeader({ title, subtitle, actions, icon }: { title: string; subtitle?: string; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
      <div className="flex items-start gap-3">
        {icon && <div className="hidden sm:flex w-11 h-11 rounded-xl bg-gov-800 text-white items-center justify-center shadow-sm shrink-0">{icon}</div>}
        <div><h1 className="text-xl sm:text-2xl font-bold text-slate-900">{title}</h1>{subtitle && <p className="text-sm text-slate-500 mt-1 max-w-3xl">{subtitle}</p>}</div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
export function Spinner({ label = 'Loading…' }: { label?: string }) { return <div className="flex items-center justify-center gap-2 py-12 text-slate-500 text-sm"><Loader2 className="w-5 h-5 animate-spin text-gov-700" />{label}</div>; }
export function EmptyState({ title, text, icon }: { title: string; text?: string; icon?: ReactNode }) { return <div className="flex flex-col items-center justify-center text-center py-12 px-4"><div className="w-12 h-12 rounded-full bg-orange-100 text-slate-400 flex items-center justify-center mb-3">{icon || <Inbox className="w-6 h-6" />}</div><div className="font-semibold text-slate-700">{title}</div>{text && <div className="text-sm text-slate-500 mt-1 max-w-md">{text}</div>}</div>; }
export function Alert({ kind = 'info', children, className = '' }: { kind?: 'info' | 'warn' | 'success' | 'error'; children: ReactNode; className?: string }) {
  const styles = { info: 'bg-sky-50 border-sky-200 text-sky-900', warn: 'bg-amber-50 border-amber-200 text-amber-900', success: 'bg-orange-100 border-orange-300 text-orange-900', error: 'bg-red-50 border-red-200 text-red-900' };
  const Icon = kind === 'warn' || kind === 'error' ? AlertTriangle : kind === 'success' ? CheckCircle2 : Info;
  return <div className={`flex gap-2 text-xs sm:text-sm border rounded-lg px-3 py-2.5 ${styles[kind]} ${className}`}><Icon className="w-4 h-4 shrink-0 mt-0.5" /><div className="leading-relaxed">{children}</div></div>;
}

/* ---------------- Status badge ---------------- */
const statusStyles: Record<string, string> = {
  'Draft': 'bg-orange-100 text-slate-700 border-orange-200', 'Plan Pending': 'bg-amber-50 text-amber-800 border-amber-200', 'Plan Approved': 'bg-blue-50 text-blue-800 border-blue-200',
  'Technical Approved': 'bg-cyan-50 text-cyan-800 border-cyan-200', 'Administrative Approval Pending': 'bg-amber-50 text-amber-800 border-amber-200', 'Work Ongoing': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Work Completed': 'bg-amber-50 text-amber-800 border-amber-200', 'Inspection Pending': 'bg-orange-50 text-orange-800 border-orange-200', 'Inspection Completed': 'bg-orange-100 text-orange-800 border-orange-300',
  'Final Bill Submitted': 'bg-violet-50 text-violet-800 border-violet-200', 'Payment Processed': 'bg-orange-100 text-orange-900 border-orange-300', 'Abandoned': 'bg-red-50 text-red-700 border-red-200',
  'Pending Assignment': 'bg-amber-50 text-amber-800 border-amber-200', 'Pending': 'bg-amber-50 text-amber-800 border-amber-200', 'Accepted': 'bg-sky-50 text-sky-800 border-sky-200', 'In Progress': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Completed': 'bg-violet-50 text-violet-800 border-violet-200', 'Returned': 'bg-orange-50 text-orange-800 border-orange-200', 'Approved': 'bg-orange-100 text-orange-800 border-orange-300', 'Rejected': 'bg-red-50 text-red-700 border-red-200',
  'Submitted to Sub-Division': 'bg-amber-50 text-amber-800 border-amber-200', 'Verified by Sub-Division': 'bg-sky-50 text-sky-800 border-sky-200', 'Recommended by Block': 'bg-indigo-50 text-indigo-800 border-indigo-200', 'Approved by District': 'bg-orange-100 text-orange-800 border-orange-300',
  'Verified': 'bg-orange-100 text-orange-800 border-orange-300', 'Pending Verification': 'bg-amber-50 text-amber-800 border-amber-200', 'Issued': 'bg-orange-100 text-orange-800 border-orange-300', 'Submitted': 'bg-violet-50 text-violet-800 border-violet-200', 'Processed': 'bg-orange-100 text-orange-900 border-orange-300',
  'Satisfactory': 'bg-orange-100 text-orange-800 border-orange-300', 'Unsatisfactory': 'bg-red-50 text-red-700 border-red-200', 'Discrepancy found': 'bg-red-50 text-red-700 border-red-200',
};
export function StatusBadge({ status, className = '' }: { status?: string | null; className?: string }) {
  if (!status) return <span className="text-slate-400">—</span>;
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${statusStyles[status] || 'bg-orange-100 text-slate-700 border-orange-200'} ${className}`}>{status}</span>;
}

/* ---------------- Form fields ---------------- */
export function Field({ label, hint, error, required, children, className = '' }: { label: string; hint?: string; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="label">{label}{required && <span className="text-red-600"> *</span>}</span>{children}{hint && !error && <span className="block text-[11px] text-slate-500 mt-1">{hint}</span>}{error && <span className="block text-[11px] text-red-600 mt-1">{error}</span>}</label>;
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) { return <input {...props} className={`input ${props.className || ''}`} />; }
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...props} className={`input ${props.className || ''}`} />; }
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...props} className={`input ${props.className || ''}`} />; }

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl', '2xl': 'max-w-6xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 no-print" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`relative w-full ${widths[size]} bg-orange-100 rounded-2xl border border-orange-200 shadow-2xl max-h-[94vh] flex flex-col overflow-hidden`}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-orange-200 bg-orange-200/80">
          <div><h3 className="font-bold text-slate-900 text-base sm:text-lg leading-snug">{title}</h3>{subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-800 p-1 rounded-lg hover:bg-orange-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto scrollbar-thin flex-1">{children}</div>
        {footer && <div className="px-5 py-3.5 border-t border-orange-200 bg-orange-200/80 flex flex-wrap items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- Tabs ---------------- */
export function Tabs({ tabs, active, onChange, className = '' }: { tabs: { key: string; label: string; count?: number }[]; active: string; onChange: (k: string) => void; className?: string }) {
  return <div className={`flex gap-1 overflow-x-auto border-b border-orange-200 scrollbar-thin ${className}`}>{tabs.map((t) => (
    <button key={t.key} onClick={() => onChange(t.key)} className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap transition -mb-px ${active === t.key ? 'border-gov-700 text-gov-800' : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-orange-300'}`}>
      {t.label}{t.count !== undefined && <span className={`ml-1.5 text-[11px] px-1.5 py-0.5 rounded-full ${active === t.key ? 'bg-gov-100 text-gov-800' : 'bg-orange-100 text-slate-600'}`}>{t.count}</span>}
    </button>
  ))}</div>;
}

/* ---------------- Misc ---------------- */
export function KeyValue({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <div className={className}><div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">{label}</div><div className="text-sm text-slate-800 mt-0.5 break-words">{children}</div></div>;
}
export function NoticeBanner() {
  return <div className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span><strong>Development / test environment:</strong> all records shown are dummy data for testing. They are not official Government of West Bengal records.</span></div>;
}
export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) { return <div className="flex items-center justify-between gap-2 mb-3"><h2 className="text-base font-bold text-slate-900">{children}</h2>{right}</div>; }

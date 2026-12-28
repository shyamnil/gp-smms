const TOKEN_KEY = 'gp_smms_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  errors: Record<string, string[]>;
  constructor(message: string, status: number, errors: Record<string, string[]> = {}) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

type Options = { method?: string; json?: any; form?: FormData; auth?: boolean };

async function parse(res: Response) {
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    if (res.status === 401 && !location.pathname.startsWith('/login') && !location.pathname.startsWith('/portal') && location.pathname !== '/') {
      window.dispatchEvent(new CustomEvent('gp-smms-unauthorized'));
    }
    const message = data?.message || `Request failed (${res.status}).`;
    throw new ApiError(message, res.status, data?.errors || {});
  }
  return data;
}

async function request(path: string, opts: Options = {}) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`;
  let body: any;
  if (opts.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.json); }
  if (opts.form) body = opts.form;
  const res = await fetch(`/api${path}`, { method: opts.method || 'GET', headers, body });
  return parse(res);
}

export const api = {
  get: (path: string, auth = true) => request(path, { auth }),
  post: (path: string, json?: any) => request(path, { method: 'POST', json }),
  put: (path: string, json?: any) => request(path, { method: 'PUT', json }),
  del: (path: string) => request(path, { method: 'DELETE' }),
  form: (path: string, form: FormData, method = 'POST') => request(path, { method, form }),
  public: (path: string) => request(path, { auth: false }),
};

function filenameFromDisposition(header: string | null, fallback: string) {
  if (!header) return fallback;
  const m = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(header);
  return m ? decodeURIComponent(m[1].replace(/"/g, '')) : fallback;
}

/** Fetch an authenticated file and either download it or open a PDF in a new tab. */
export async function fetchFile(path: string, opts: { fallbackName?: string; open?: boolean } = {}) {
  const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${tokenStore.get() || ''}` } });
  if (!res.ok) {
    let msg = `Could not download the file (${res.status}).`;
    try { const d = await res.json(); msg = d.message || msg; } catch { /* ignore */ }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const name = filenameFromDisposition(res.headers.get('Content-Disposition'), opts.fallbackName || 'download.pdf');
  const url = URL.createObjectURL(blob);
  if (opts.open && (blob.type.includes('pdf') || name.toLowerCase().endsWith('.pdf'))) {
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else {
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return name;
}

/** POST a form and download the binary response (for example a ZIP of work orders). */
export async function fetchPostFile(path: string, form: FormData, fallbackName = 'download.zip') {
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { Authorization: `Bearer ${tokenStore.get() || ''}`, Accept: 'application/json' }, body: form });
  if (!res.ok) {
    let msg = `Could not download the file (${res.status}).`;
    try { const d = await res.json(); msg = d.message || msg; } catch { /* ignore */ }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const name = filenameFromDisposition(res.headers.get('Content-Disposition'), fallbackName);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return name;
}

export const money = (v: number | string | null | undefined, decimals = 0) => {
  const n = Number(v || 0);
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};
export const shortMoney = (v: number | string | null | undefined) => {
  const n = Number(v || 0);
  if (n >= 1e7) return '₹' + (n / 1e7).toFixed(2) + ' Cr';
  if (n >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' Lakh';
  return money(n);
};
export const fmtDate = (v?: string | null) => {
  if (!v) return '—';
  const d = new Date(v.includes('T') ? v : v.replace(' ', 'T'));
  if (isNaN(d.getTime())) return v;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
export const fmtDateTime = (v?: string | null) => {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return v;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
export const yesNo = (v: any) => (v ? 'Yes' : 'No');
export const todayISO = () => new Date().toISOString().slice(0, 10);

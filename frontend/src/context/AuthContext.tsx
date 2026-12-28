import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { api, tokenStore } from '../lib/api';

export type AuthUser = {
  id: number; name: string; email: string; employee_code?: string; designation?: string; mobile?: string;
  role: string; role_label: string; role_level: number; office_name: string; must_change_password?: boolean;
  office: { district_id?: number; district?: string; subdivision_id?: number; subdivision?: string; block_id?: number; block?: string; gp_id?: number; gp?: string; gp_code?: string };
};

type AuthCtx = { user: AuthUser | null; loading: boolean; login: (login: string, password: string) => Promise<AuthUser>; logout: () => Promise<void>; refresh: () => Promise<void> };
const Ctx = createContext<AuthCtx>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (!tokenStore.get()) { setUser(null); setLoading(false); return; }
    try { const d = await api.get('/auth/me'); setUser(d.user); }
    catch { tokenStore.clear(); setUser(null); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    refresh();
    const onUnauthorized = () => { tokenStore.clear(); setUser(null); };
    window.addEventListener('gp-smms-unauthorized', onUnauthorized);
    return () => window.removeEventListener('gp-smms-unauthorized', onUnauthorized);
  }, []);

  const login = async (loginId: string, password: string) => {
    const d = await api.post('/auth/login', { login: loginId, password, device_name: 'gp-smms-web' });
    tokenStore.set(d.token); setUser(d.user); return d.user as AuthUser;
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    tokenStore.clear(); setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, logout, refresh }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);

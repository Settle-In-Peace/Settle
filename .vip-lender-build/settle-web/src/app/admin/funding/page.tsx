'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getStoredToken, getStoredUser } from '@/lib/authUtils';
import { API_URL } from '@/lib/apiUrl';

type Lender = {
  id: string;
  name: string;
  productTypes: string[];
  minCreditScore?: number | null;
  minTimeInBusinessMonths?: number | null;
  minMonthlyRevenue?: number | null;
  compensationModel: string;
  referralLinkPattern?: string | null;
  repContact?: { name?: string; email?: string; phone?: string; notes?: string } | null;
  vettingNotes?: string | null;
  active: boolean;
  createdAt?: string;
};

type AdminUser = {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role?: string;
  vipTier?: string | null;
  createdAt?: string;
};

type Application = {
  id: string;
  userId: string;
  lenderId: string;
  status: 'matched' | 'applied' | 'approved' | 'funded' | 'declined';
  adminNotes?: string | null;
  matchedAt?: string | null;
  appliedAt?: string | null;
  approvedAt?: string | null;
  fundedAt?: string | null;
  declinedAt?: string | null;
  updatedAt?: string;
  userEmail?: string | null;
  userName?: string | null;
  lenderName?: string | null;
};

const emptyLenderForm = {
  name: '',
  productTypes: ['business_card'] as string[],
  minCreditScore: '640',
  minTimeInBusinessMonths: '12',
  minMonthlyRevenue: '',
  compensationModel: 'lender_paid_flat',
  referralLinkPattern: '',
  repName: '',
  repEmail: '',
  repPhone: '',
  repNotes: '',
  vettingNotes: '',
  active: false,
};

type LenderForm = typeof emptyLenderForm;
const PRODUCT_TYPES = ['business_card', 'line_of_credit', 'term_loan', 'sba_adjacent'];
const STATUSES = ['matched', 'applied', 'approved', 'funded', 'declined'];
const inputCls = 'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500';
const labelCls = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-500';

export default function AdminFundingPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [lenders, setLenders] = useState<Lender[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [lenderForm, setLenderForm] = useState<LenderForm>(emptyLenderForm);
  const [editingLenderId, setEditingLenderId] = useState('');
  const [savingLender, setSavingLender] = useState(false);
  const [vipBusy, setVipBusy] = useState('');
  const [appNotes, setAppNotes] = useState<Record<string, string>>({});

  const authHeaders = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

  const loadAll = useCallback(async (token: string) => {
    setLoading(true);
    setError('');
    try {
      const [lendersRes, appsRes] = await Promise.all([
        fetch(`${API_URL}/admin/funding/lenders`, { headers: authHeaders(token) }),
        fetch(`${API_URL}/admin/funding/applications`, { headers: authHeaders(token) }),
      ]);
      if (!lendersRes.ok || !appsRes.ok) throw new Error(`Failed to load funding administration (HTTP ${!lendersRes.ok ? lendersRes.status : appsRes.status})`);
      setLenders(await lendersRes.json());
      const apps = await appsRes.json() as Application[];
      setApplications(apps);
      setAppNotes(Object.fromEntries(apps.map((a) => [a.id, a.adminNotes || ''])));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load funding administration');
    } finally {
      setLoading(false);
    }
  }, []);

  const searchUsers = useCallback(async (q = userQuery) => {
    const token = getStoredToken();
    if (!token) return;
    const res = await fetch(`${API_URL}/admin/funding/users?query=${encodeURIComponent(q)}`, { headers: authHeaders(token) });
    if (res.ok) setUsers(await res.json());
  }, [userQuery]);

  useEffect(() => {
    const token = getStoredToken();
    const parsed = getStoredUser();
    if (!token || !parsed || parsed.role !== 'admin') {
      router.push('/login');
      return;
    }
    setReady(true);
    void loadAll(token);
    void searchUsers('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, loadAll]);

  const setFormField = (key: keyof LenderForm, value: string | boolean | string[]) => {
    setLenderForm((f) => ({ ...f, [key]: value }));
  };

  const editLender = (lender: Lender) => {
    setEditingLenderId(lender.id);
    setLenderForm({
      name: lender.name || '',
      productTypes: lender.productTypes || [],
      minCreditScore: lender.minCreditScore != null ? String(lender.minCreditScore) : '',
      minTimeInBusinessMonths: lender.minTimeInBusinessMonths != null ? String(lender.minTimeInBusinessMonths) : '',
      minMonthlyRevenue: lender.minMonthlyRevenue != null ? String(lender.minMonthlyRevenue) : '',
      compensationModel: lender.compensationModel || 'lender_paid_flat',
      referralLinkPattern: lender.referralLinkPattern || '',
      repName: lender.repContact?.name || '',
      repEmail: lender.repContact?.email || '',
      repPhone: lender.repContact?.phone || '',
      repNotes: lender.repContact?.notes || '',
      vettingNotes: lender.vettingNotes || '',
      active: lender.active === true,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveLender = async (event: React.FormEvent) => {
    event.preventDefault();
    const token = getStoredToken();
    if (!token) return;
    setSavingLender(true);
    setError('');
    setSuccess('');
    try {
      const payload: Record<string, unknown> = {
        name: lenderForm.name,
        productTypes: lenderForm.productTypes,
        compensationModel: lenderForm.compensationModel,
        referralLinkPattern: lenderForm.referralLinkPattern || undefined,
        repContact: lenderForm.repName || lenderForm.repEmail || lenderForm.repPhone || lenderForm.repNotes
          ? { name: lenderForm.repName || undefined, email: lenderForm.repEmail || undefined, phone: lenderForm.repPhone || undefined, notes: lenderForm.repNotes || undefined }
          : undefined,
        vettingNotes: lenderForm.vettingNotes || undefined,
        active: lenderForm.active,
      };
      if (lenderForm.minCreditScore) payload.minCreditScore = Number(lenderForm.minCreditScore);
      if (lenderForm.minTimeInBusinessMonths) payload.minTimeInBusinessMonths = Number(lenderForm.minTimeInBusinessMonths);
      if (lenderForm.minMonthlyRevenue) payload.minMonthlyRevenue = Number(lenderForm.minMonthlyRevenue);
      const res = await fetch(`${API_URL}/admin/funding/lenders${editingLenderId ? `/${editingLenderId}` : ''}`, {
        method: editingLenderId ? 'PATCH' : 'POST',
        headers: authHeaders(token),
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(Array.isArray(body.message) ? body.message.join(', ') : body.message || `Failed to save lender (HTTP ${res.status})`);
      setSuccess(editingLenderId ? 'Lender updated' : 'Lender created inactive unless explicitly activated');
      setLenderForm(emptyLenderForm);
      setEditingLenderId('');
      await loadAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lender');
    } finally {
      setSavingLender(false);
    }
  };

  const toggleVip = async (user: AdminUser, vip: boolean) => {
    const token = getStoredToken();
    if (!token) return;
    setVipBusy(user.id);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`${API_URL}/admin/funding/users/${user.id}/vip`, {
        method: 'PATCH',
        headers: authHeaders(token),
        body: JSON.stringify({ vip }),
      });
      if (!res.ok) throw new Error(`Failed to update VIP flag (HTTP ${res.status})`);
      setSuccess(`${vip ? 'Granted' : 'Revoked'} VIP for ${user.email}`);
      await searchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update VIP flag');
    } finally {
      setVipBusy('');
    }
  };

  const updateApplication = async (app: Application, status: string) => {
    const token = getStoredToken();
    if (!token) return;
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`${API_URL}/admin/funding/applications/${app.id}`, {
        method: 'PATCH',
        headers: authHeaders(token),
        body: JSON.stringify({ status, adminNotes: appNotes[app.id] || '' }),
      });
      if (!res.ok) throw new Error(`Failed to update application (HTTP ${res.status})`);
      setSuccess(`Application marked ${status}`);
      await loadAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update application');
    }
  };

  const deactivateLender = async (lender: Lender) => {
    const token = getStoredToken();
    if (!token) return;
    const res = await fetch(`${API_URL}/admin/funding/lenders/${lender.id}`, { method: 'DELETE', headers: authHeaders(token) });
    if (res.ok) {
      setSuccess(`${lender.name} deactivated`);
      await loadAll(token);
    } else setError(`Failed to deactivate lender (HTTP ${res.status})`);
  };

  if (!ready) return null;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Funding match administration</h1>
          <p className="mt-1 text-sm text-zinc-500">VIP grants, vetted lender catalog, and funding outcome pipeline. Catalog rows stay inactive until explicitly activated.</p>
        </div>
        <button onClick={() => { const token = getStoredToken(); if (token) void loadAll(token); }} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800">Refresh</button>
      </div>

      {error && <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}
      {success && <div className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">{success}</div>}

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-sm font-semibold text-zinc-200">{editingLenderId ? 'Edit lender' : 'Create lender'}</h2>
          <form onSubmit={saveLender} className="mt-4 grid gap-3 md:grid-cols-2">
            <label><span className={labelCls}>Name</span><input required className={inputCls} value={lenderForm.name} onChange={(e) => setFormField('name', e.target.value)} /></label>
            <label><span className={labelCls}>Compensation model</span><select className={inputCls} value={lenderForm.compensationModel} onChange={(e) => setFormField('compensationModel', e.target.value)}><option value="lender_paid_flat">lender paid flat</option><option value="lender_paid_pct">lender paid pct</option><option value="fallback_success_fee">fallback success fee</option></select></label>
            <div className="md:col-span-2">
              <span className={labelCls}>Product types</span>
              <div className="flex flex-wrap gap-2">
                {PRODUCT_TYPES.map((type) => (
                  <label key={type} className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold ${lenderForm.productTypes.includes(type) ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-zinc-700 text-zinc-400'}`}>
                    <input type="checkbox" className="sr-only" checked={lenderForm.productTypes.includes(type)} onChange={(e) => setFormField('productTypes', e.target.checked ? [...lenderForm.productTypes, type] : lenderForm.productTypes.filter((t) => t !== type))} />
                    {type.replace(/_/g, ' ')}
                  </label>
                ))}
              </div>
            </div>
            <label><span className={labelCls}>Min credit score</span><input type="number" min="300" max="850" className={inputCls} value={lenderForm.minCreditScore} onChange={(e) => setFormField('minCreditScore', e.target.value)} /></label>
            <label><span className={labelCls}>Min months in business</span><input type="number" min="0" className={inputCls} value={lenderForm.minTimeInBusinessMonths} onChange={(e) => setFormField('minTimeInBusinessMonths', e.target.value)} /></label>
            <label><span className={labelCls}>Monthly revenue floor ($)</span><input type="number" min="0" className={inputCls} value={lenderForm.minMonthlyRevenue} onChange={(e) => setFormField('minMonthlyRevenue', e.target.value)} /></label>
            <label><span className={labelCls}>Referral link pattern</span><input className={inputCls} placeholder="https://…/{applicationId}" value={lenderForm.referralLinkPattern} onChange={(e) => setFormField('referralLinkPattern', e.target.value)} /></label>
            <label><span className={labelCls}>Rep name</span><input className={inputCls} value={lenderForm.repName} onChange={(e) => setFormField('repName', e.target.value)} /></label>
            <label><span className={labelCls}>Rep email</span><input className={inputCls} value={lenderForm.repEmail} onChange={(e) => setFormField('repEmail', e.target.value)} /></label>
            <label><span className={labelCls}>Rep phone</span><input className={inputCls} value={lenderForm.repPhone} onChange={(e) => setFormField('repPhone', e.target.value)} /></label>
            <label><span className={labelCls}>Rep notes</span><input className={inputCls} value={lenderForm.repNotes} onChange={(e) => setFormField('repNotes', e.target.value)} /></label>
            <label className="md:col-span-2"><span className={labelCls}>Vetting notes</span><textarea rows={3} className={inputCls} value={lenderForm.vettingNotes} onChange={(e) => setFormField('vettingNotes', e.target.value)} /></label>
            <label className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-200 md:col-span-2">
              <input type="checkbox" checked={lenderForm.active} onChange={(e) => setFormField('active', e.target.checked)} />
              Active — visible in member matching. Only activate after written approval/agreement.
            </label>
            <div className="flex gap-2 md:col-span-2">
              <button disabled={savingLender} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-60">{savingLender ? 'Saving…' : editingLenderId ? 'Save lender' : 'Create lender'}</button>
              {editingLenderId && <button type="button" onClick={() => { setEditingLenderId(''); setLenderForm(emptyLenderForm); }} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-bold text-zinc-300">Cancel</button>}
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-sm font-semibold text-zinc-200">VIP member access</h2>
          <div className="mt-3 flex gap-2">
            <input className={inputCls} placeholder="Search member email or name" value={userQuery} onChange={(e) => setUserQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void searchUsers(); }} />
            <button onClick={() => void searchUsers()} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs font-bold text-zinc-300 hover:bg-zinc-800">Search</button>
          </div>
          <div className="mt-4 max-h-[360px] overflow-y-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-zinc-900 text-xs uppercase tracking-wide text-zinc-500"><tr><th className="p-3">Member</th><th className="p-3">VIP</th><th className="p-3 text-right">Action</th></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-t border-zinc-800 text-zinc-300">
                    <td className="p-3"><div className="font-medium text-zinc-100">{user.email}</div><div className="text-xs text-zinc-500">{[user.firstName, user.lastName].filter(Boolean).join(' ') || user.role || 'member'}</div></td>
                    <td className="p-3">{user.vipTier === 'vip' ? <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-bold text-emerald-300">VIP</span> : <span className="text-xs text-zinc-500">no</span>}</td>
                    <td className="p-3 text-right"><button disabled={vipBusy === user.id} onClick={() => void toggleVip(user, user.vipTier !== 'vip')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${user.vipTier === 'vip' ? 'border border-red-500/30 text-red-300' : 'bg-emerald-600 text-white'} disabled:opacity-60`}>{user.vipTier === 'vip' ? 'Revoke' : 'Grant VIP'}</button></td>
                  </tr>
                ))}
                {!users.length && <tr><td colSpan={3} className="p-6 text-center text-zinc-500">No members found</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold text-zinc-200">Lender catalog</h2><span className="text-xs text-zinc-500">{lenders.length} rows · {lenders.filter((l) => l.active).length} active</span></div>
        {loading ? <p className="text-sm text-zinc-500">Loading…</p> : (
          <div className="overflow-x-auto">
            <table className="min-w-[980px] w-full text-left text-sm">
              <thead><tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500"><th className="pb-2 pr-4">Lender</th><th className="pb-2 pr-4">Products</th><th className="pb-2 pr-4">Minimums</th><th className="pb-2 pr-4">Compensation</th><th className="pb-2 pr-4">Handoff</th><th className="pb-2 pr-4">Status</th><th className="pb-2 text-right">Actions</th></tr></thead>
              <tbody>
                {lenders.map((lender) => (
                  <tr key={lender.id} className="border-b border-zinc-800/60 text-zinc-300">
                    <td className="py-3 pr-4"><div className="font-medium text-zinc-100">{lender.name}</div><div className="max-w-xs truncate text-xs text-zinc-500">{lender.vettingNotes || 'no vetting notes'}</div></td>
                    <td className="py-3 pr-4 text-xs">{lender.productTypes?.map((p) => p.replace(/_/g, ' ')).join(', ')}</td>
                    <td className="py-3 pr-4 text-xs">score {lender.minCreditScore ?? '—'} · {lender.minTimeInBusinessMonths ?? '—'} mo · {lender.minMonthlyRevenue != null ? `$${lender.minMonthlyRevenue.toLocaleString()}/mo` : '—'}</td>
                    <td className="py-3 pr-4 text-xs">{lender.compensationModel.replace(/_/g, ' ')}</td>
                    <td className="py-3 pr-4 text-xs">{lender.referralLinkPattern ? 'tracked link' : lender.repContact ? 'rep contact only' : 'not configured'}</td>
                    <td className="py-3 pr-4"><span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${lender.active ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-zinc-700 bg-zinc-800 text-zinc-400'}`}>{lender.active ? 'active' : 'inactive'}</span></td>
                    <td className="py-3 text-right"><button onClick={() => editLender(lender)} className="mr-2 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300">Edit</button>{lender.active && <button onClick={() => void deactivateLender(lender)} className="rounded-lg border border-red-500/30 px-2.5 py-1 text-xs text-red-300">Deactivate</button>}</td>
                  </tr>
                ))}
                {!lenders.length && <tr><td colSpan={7} className="py-8 text-center text-zinc-500">Catalog is empty. No lenders are shown to members.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold text-zinc-200">Funding applications</h2><span className="text-xs text-zinc-500">{applications.length} latest rows</span></div>
        <div className="overflow-x-auto">
          <table className="min-w-[1040px] w-full text-left text-sm">
            <thead><tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500"><th className="pb-2 pr-4">Member</th><th className="pb-2 pr-4">Lender</th><th className="pb-2 pr-4">Status</th><th className="pb-2 pr-4">Timestamps</th><th className="pb-2 pr-4">Admin notes</th><th className="pb-2 text-right">Update</th></tr></thead>
            <tbody>
              {applications.map((app) => (
                <tr key={app.id} className="border-b border-zinc-800/60 align-top text-zinc-300">
                  <td className="py-3 pr-4"><div className="font-medium text-zinc-100">{app.userEmail || app.userId}</div><div className="text-xs text-zinc-500">{app.userName || ''}</div></td>
                  <td className="py-3 pr-4">{app.lenderName || app.lenderId}</td>
                  <td className="py-3 pr-4"><span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-xs font-bold text-blue-300">{app.status}</span></td>
                  <td className="py-3 pr-4 text-xs text-zinc-500">matched {app.matchedAt ? new Date(app.matchedAt).toLocaleDateString() : '—'}<br />updated {app.updatedAt ? new Date(app.updatedAt).toLocaleDateString() : '—'}</td>
                  <td className="py-3 pr-4"><textarea rows={2} className="w-64 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200" value={appNotes[app.id] || ''} onChange={(e) => setAppNotes((n) => ({ ...n, [app.id]: e.target.value }))} /></td>
                  <td className="py-3 text-right"><div className="flex justify-end gap-2"><select className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200" value={app.status} onChange={(e) => void updateApplication(app, e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select><button onClick={() => void updateApplication(app, app.status)} className="rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-300">Save notes</button></div></td>
                </tr>
              ))}
              {!applications.length && <tr><td colSpan={6} className="py-8 text-center text-zinc-500">No funding applications yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

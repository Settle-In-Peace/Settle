'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getStoredToken, getStoredUser } from '@/lib/authUtils';
import { API_URL } from '@/lib/apiUrl';

type MoneyBucket = { count: number; cents: number };
type CommissionTypeBucket = {
  count: number;
  cents: number;
  pendingCents: number;
  approvedCents: number;
  paidCents: number;
};

interface ReferralOverview {
  generatedAt: string;
  partners: {
    total: number;
    active: number;
    byVertical: Record<string, { total: number; active: number }>;
  };
  referrals: { total: number; sharingProgress: number };
  milestones: { thisMonth: number };
  salesReps: { total: number; active: number };
  commissions: {
    totalCount: number;
    totalCents: number;
    byStatus: Record<string, MoneyBucket>;
    byType: Record<string, CommissionTypeBucket>;
  };
  consumerReferrals: {
    codesIssued: number;
    clicks: number;
    signups: number;
    activations: number;
  };
}

interface PartnerRow {
  id: string;
  businessName: string;
  vertical: string;
  referralCode: string;
  status: string;
  city?: string | null;
  state?: string | null;
  contactName?: string | null;
  recruitingRepCode?: string | null;
  createdAt?: string;
  referralCount: number;
  sharedReferralCount: number;
}

interface CommissionRow {
  id: string;
  repId: string;
  partnerId: string;
  type: string;
  amountCents: number;
  status: string;
  note?: string | null;
  createdAt?: string;
  repCode?: string | null;
  repName?: string | null;
  partnerBusinessName?: string | null;
}

interface RepRow {
  id: string;
  email: string;
  repCode: string;
  name: string;
  active: boolean;
  createdAt?: string;
  recruitedPartners?: number;
}

const fmtDate = (value?: string) => (value ? new Date(value).toLocaleDateString() : '—');
const fmtMoney = (cents?: number) =>
  `$${((cents || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const label = (value?: string | null) => (value ? value.replace(/_/g, ' ') : '—');

function Stat({ label: statLabel, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">{statLabel}</p>
      <p className="mt-1 text-2xl font-bold text-zinc-100">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-8 text-center text-zinc-500">
        {children}
      </td>
    </tr>
  );
}

export default function AdminReferralsPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<ReferralOverview | null>(null);
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [reps, setReps] = useState<RepRow[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [savingRep, setSavingRep] = useState(false);
  const [repForm, setRepForm] = useState({ email: '', repCode: '', name: '' });

  const authHeaders = (token: string) => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  });

  const loadData = async (token: string) => {
    setLoading(true);
    setError('');
    try {
      const [overviewRes, partnersRes, commissionsRes, repsRes] = await Promise.all([
        fetch(`${API_URL}/referral-partners/admin/overview`, { headers: authHeaders(token) }),
        fetch(`${API_URL}/referral-partners/admin/partners`, { headers: authHeaders(token) }),
        fetch(`${API_URL}/referral-partners/admin/commissions`, { headers: authHeaders(token) }),
        fetch(`${API_URL}/referral-partners/admin/reps`, { headers: authHeaders(token) }),
      ]);
      const responses = [overviewRes, partnersRes, commissionsRes, repsRes];
      const failed = responses.find((res) => !res.ok);
      if (failed) throw new Error(`Failed to load referral administration data (HTTP ${failed.status})`);
      const [overviewJson, partnersJson, commissionsJson, repsJson] = await Promise.all(
        responses.map((res) => res.json()),
      );
      setOverview(overviewJson);
      setPartners(partnersJson);
      setCommissions(commissionsJson);
      setReps(repsJson);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load referral administration data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = getStoredToken();
    const parsed = getStoredUser();
    if (!token || !parsed || parsed.role !== 'admin') {
      router.push('/login');
      return;
    }
    setReady(true);
    void loadData(token);
  }, [router]);

  const createRep = async (event: React.FormEvent) => {
    event.preventDefault();
    const token = getStoredToken();
    if (!token) return;
    setSavingRep(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`${API_URL}/referral-partners/admin/reps`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify(repForm),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Failed to create sales rep (HTTP ${res.status})`);
      }
      setSuccess('Sales rep created');
      setRepForm({ email: '', repCode: '', name: '' });
      await loadData(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create sales rep');
    } finally {
      setSavingRep(false);
    }
  };

  if (!ready) return null;

  const activeVerticals = overview
    ? Object.entries(overview.partners.byVertical)
        .filter(([, counts]) => counts.total > 0)
        .map(([vertical, counts]) => `${label(vertical)} ${counts.active}/${counts.total}`)
        .join(' · ')
    : '';

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Referrals</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Partner referrals, consumer referral activity, sales reps, and commission ledger entries.
            {overview?.generatedAt && (
              <span className="ml-2 text-zinc-600">generated {new Date(overview.generatedAt).toLocaleString()}</span>
            )}
          </p>
        </div>
        <button
          onClick={() => {
            const token = getStoredToken();
            if (token) void loadData(token);
          }}
          className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>
      )}
      {success && (
        <div className="mb-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {loading && !overview ? (
        <p className="text-sm text-zinc-500">Loading referral administration data…</p>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            <Stat label="Partners" value={overview?.partners.total ?? 0} sub={`${overview?.partners.active ?? 0} active`} />
            <Stat
              label="Partner referrals"
              value={overview?.referrals.total ?? 0}
              sub={`${overview?.referrals.sharingProgress ?? 0} sharing progress`}
            />
            <Stat label="Milestones" value={overview?.milestones.thisMonth ?? 0} sub="this month" />
            <Stat
              label="Consumer signups"
              value={overview?.consumerReferrals.signups ?? 0}
              sub={`${overview?.consumerReferrals.activations ?? 0} activated`}
            />
            <Stat
              label="Pending"
              value={fmtMoney(overview?.commissions.byStatus.pending?.cents)}
              sub={`${overview?.commissions.byStatus.pending?.count ?? 0} entries`}
            />
            <Stat
              label="Approved"
              value={fmtMoney(overview?.commissions.byStatus.approved?.cents)}
              sub={`${overview?.commissions.byStatus.approved?.count ?? 0} entries`}
            />
            <Stat
              label="Paid"
              value={fmtMoney(overview?.commissions.byStatus.paid?.cents)}
              sub={`${overview?.commissions.byStatus.paid?.count ?? 0} entries`}
            />
            <Stat
              label="Consumer clicks"
              value={overview?.consumerReferrals.clicks ?? 0}
              sub={`${overview?.consumerReferrals.codesIssued ?? 0} codes issued`}
            />
          </div>

          {activeVerticals && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-2 text-sm font-semibold text-zinc-200">Partners by vertical</h2>
              <p className="text-sm text-zinc-400">{activeVerticals}</p>
            </div>
          )}

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-zinc-200">Partners</h2>
              <span className="text-xs text-zinc-500">{partners.length} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-[860px] w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-xs uppercase tracking-wider text-zinc-500">
                    <th className="pb-2 pr-4">Business</th>
                    <th className="pb-2 pr-4">Vertical</th>
                    <th className="pb-2 pr-4">Code</th>
                    <th className="pb-2 pr-4">Rep</th>
                    <th className="pb-2 pr-4">Referrals</th>
                    <th className="pb-2 pr-4">Status</th>
                    <th className="pb-2">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {partners.map((partner) => (
                    <tr key={partner.id} className="border-b border-zinc-800/60 text-zinc-300">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-zinc-100">{partner.businessName}</div>
                        <div className="text-xs text-zinc-500">
                          {[partner.contactName, partner.city, partner.state].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </td>
                      <td className="py-3 pr-4 capitalize">{label(partner.vertical)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-zinc-300">{partner.referralCode}</td>
                      <td className="py-3 pr-4">{partner.recruitingRepCode || '—'}</td>
                      <td className="py-3 pr-4">
                        <span className="font-semibold text-zinc-100">{partner.referralCount}</span>
                        <span className="ml-1 text-xs text-zinc-500">total</span>
                        <span className="mx-1 text-zinc-700">/</span>
                        <span className="font-semibold text-zinc-100">{partner.sharedReferralCount}</span>
                        <span className="ml-1 text-xs text-zinc-500">shared</span>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] ${
                            partner.status === 'active'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {partner.status}
                        </span>
                      </td>
                      <td className="py-3 text-zinc-500">{fmtDate(partner.createdAt)}</td>
                    </tr>
                  ))}
                  {!partners.length && <EmptyRow colSpan={7}>No partners found</EmptyRow>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-zinc-200">Commission ledger</h2>
              <span className="text-xs text-zinc-500">{commissions.length} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-[760px] w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-xs uppercase tracking-wider text-zinc-500">
                    <th className="pb-2 pr-4">Rep</th>
                    <th className="pb-2 pr-4">Type</th>
                    <th className="pb-2 pr-4">Amount</th>
                    <th className="pb-2 pr-4">Status</th>
                    <th className="pb-2 pr-4">Partner</th>
                    <th className="pb-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {commissions.map((commission) => (
                    <tr key={commission.id} className="border-b border-zinc-800/60 text-zinc-300">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-zinc-100">{commission.repName || '—'}</div>
                        <div className="text-xs text-zinc-500">{commission.repCode || '—'}</div>
                      </td>
                      <td className="py-3 pr-4 capitalize">{label(commission.type)}</td>
                      <td className="py-3 pr-4 font-semibold text-zinc-100">{fmtMoney(commission.amountCents)}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                          {commission.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4">{commission.partnerBusinessName || '—'}</td>
                      <td className="py-3 text-zinc-500">{fmtDate(commission.createdAt)}</td>
                    </tr>
                  ))}
                  {!commissions.length && <EmptyRow colSpan={6}>No commission ledger entries found</EmptyRow>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-zinc-200">Sales reps</h2>
                <span className="text-xs text-zinc-500">
                  {overview?.salesReps.active ?? reps.filter((rep) => rep.active).length} active of {reps.length}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[620px] w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-xs uppercase tracking-wider text-zinc-500">
                      <th className="pb-2 pr-4">Rep code</th>
                      <th className="pb-2 pr-4">Name</th>
                      <th className="pb-2 pr-4">Email</th>
                      <th className="pb-2 pr-4">Partners</th>
                      <th className="pb-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reps.map((rep) => (
                      <tr key={rep.id} className="border-b border-zinc-800/60 text-zinc-300">
                        <td className="py-3 pr-4 font-mono text-xs text-zinc-100">{rep.repCode}</td>
                        <td className="py-3 pr-4 font-medium text-zinc-100">{rep.name}</td>
                        <td className="py-3 pr-4">{rep.email}</td>
                        <td className="py-3 pr-4">{rep.recruitedPartners ?? 0}</td>
                        <td className="py-3">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] ${
                              rep.active
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            {rep.active ? 'active' : 'inactive'}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {!reps.length && <EmptyRow colSpan={5}>No sales reps found</EmptyRow>}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-4 text-sm font-semibold text-zinc-200">Create sales rep</h2>
              <form onSubmit={createRep} className="space-y-3">
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={repForm.email}
                  onChange={(event) => setRepForm({ ...repForm, email: event.target.value })}
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100"
                />
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  pattern="[A-Za-z0-9-]{3,24}"
                  title="3–24 letters, numbers, or hyphens"
                  placeholder="Rep code"
                  value={repForm.repCode}
                  onChange={(event) => setRepForm({ ...repForm, repCode: event.target.value.toUpperCase() })}
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100"
                />
                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Name"
                  value={repForm.name}
                  onChange={(event) => setRepForm({ ...repForm, name: event.target.value })}
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100"
                />
                <button
                  type="submit"
                  disabled={savingRep}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {savingRep ? 'Creating…' : 'Create sales rep'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

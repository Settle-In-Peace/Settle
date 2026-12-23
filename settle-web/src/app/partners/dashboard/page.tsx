'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';
import { API_URL } from '@/lib/api';

interface Milestone {
  type: string;
  metadata?: { roundNumber?: number; totalDeleted?: number };
  at: string;
}

interface ReferralRow {
  referralId: string;
  displayName: string;
  since: string;
  milestones: Milestone[];
}

interface ReferralsResponse {
  partner: { businessName: string; vertical: string; referralCode: string; referralPath: string };
  referrals: ReferralRow[];
}

interface Stats {
  totalReferrals: number;
  sharingProgress: number;
  anonymous: number;
  active: number;
  milestonesThisMonth: number;
  reengageAlerts30d: number;
}

interface Alert {
  referralId: string;
  displayName: string;
  type: string;
  metadata?: { roundNumber?: number; totalDeleted?: number };
  at: string;
  action: string;
}

function milestoneLabel(m: Pick<Milestone, 'type' | 'metadata'>) {
  const round = m.metadata?.roundNumber;
  const deleted = m.metadata?.totalDeleted;
  switch (m.type) {
    case 'report_imported':
      return 'Report imported';
    case 'monitoring_enrolled':
      return 'Monitoring active';
    case 'dispute_round_sent':
      return `Dispute round ${round || ''} sent`.replace('  ', ' ');
    case 'dispute_round_completed':
      return `Dispute round ${round || ''} completed`.replace('  ', ' ');
    case 'items_deleted':
      return `${deleted || 1} item${deleted === 1 ? '' : 's'} deleted`;
    default:
      return m.type.replace(/_/g, ' ');
  }
}

function alertTone(type: string) {
  if (type === 'items_deleted' || type === 'dispute_round_completed') {
    return 'border-emerald-700/70 bg-emerald-950/40 text-emerald-200';
  }
  return 'border-slate-700 bg-slate-900/70 text-slate-200';
}

async function copyText(text: string): Promise<boolean> {
  // Clipboard API requires a secure context; fall back to the hidden-textarea
  // trick so the button still works over plain HTTP or older browsers.
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function PartnerDashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [referralData, setReferralData] = useState<ReferralsResponse | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [subActive, setSubActive] = useState<boolean | null>(null);
  const [subscribing, setSubscribing] = useState(false);
  const [subNotice, setSubNotice] = useState('');

  useEffect(() => {
    const t = getToken();
    setToken(t);
    if (!t) { setLoading(false); return; }
    const headers = { Authorization: `Bearer ${t}` };
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('partner_sub') === 'success') setSubNotice('Subscription active — your pipeline is unlocked.');
      if (params.get('partner_sub') === 'cancelled') setSubNotice('Checkout cancelled — nothing was charged.');
    }
    // Referral link + identity load for everyone; pipeline visibility is
    // gated behind the flat-rate subscription.
    fetch(`${API_URL}/partners/me/subscription`, { headers })
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load subscription status');
        return res.json() as Promise<{ active: boolean }>;
      })
      .then(async (sub) => {
        setSubActive(sub.active);
        const referralsResponse = await fetch(`${API_URL}/partners/me/referrals?peek=1`, { headers }).then(async (res) => {
          // The referrals endpoint is subscription-gated; the partner identity
          // (referral link) still needs to render for unsubscribed partners,
          // so fall back to the profile endpoint for the link.
          if (res.ok) return res.json() as Promise<ReferralsResponse>;
          const prof = await fetch(`${API_URL}/partners/me`, { headers });
          if (!prof.ok) throw new Error((await prof.json().catch(() => ({}))).message || 'No partner profile on this account yet');
          const p = await prof.json();
          return { partner: p, referrals: [] } as ReferralsResponse;
        });
        setReferralData(referralsResponse);
        if (!sub.active) return;
        const [statsResponse, alertsResponse] = await Promise.all([
          fetch(`${API_URL}/partners/me/stats`, { headers }).then(async (res) => {
            if (!res.ok) throw new Error('Could not load partner stats');
            return res.json() as Promise<Stats>;
          }),
          fetch(`${API_URL}/partners/me/alerts?days=30`, { headers }).then(async (res) => {
            if (!res.ok) throw new Error('Could not load re-engage alerts');
            return res.json() as Promise<{ alerts: Alert[] }>;
          }),
        ]);
        setStats(statsResponse);
        setAlerts(alertsResponse.alerts || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSubscribe = async () => {
    if (!token || subscribing) return;
    setSubscribing(true);
    try {
      const res = await fetch(`${API_URL}/partners/me/subscribe`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.checkoutUrl) {
        throw new Error(body.message || 'Could not start checkout');
      }
      window.location.href = body.checkoutUrl;
    } catch (e) {
      setSubNotice(e instanceof Error ? e.message : 'Could not start checkout');
      setSubscribing(false);
    }
  };

  const handleCopyLink = async () => {
    if (!referralData) return;
    const url = `https://settleinpeace.com${referralData.partner.referralPath}`;
    const ok = await copyText(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!token) {
    return (
      <main className="min-h-screen bg-slate-950 px-6 py-24 text-center text-slate-100">
        <p>You need to sign in first.</p>
        <Link href="/login?next=/partners/dashboard" className="mt-4 inline-block rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950">Sign in</Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Boomerang pipeline</p>
            <h1 className="mt-2 text-3xl font-bold">Partner dashboard</h1>
          </div>
          <Link href="/partners" className="text-sm text-emerald-300 underline underline-offset-4">Program details</Link>
        </div>

        {subNotice && (
          <div className="mt-6 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-4 text-sm text-emerald-200">{subNotice}</div>
        )}
        {loading && <p className="mt-6 text-slate-400">Loading…</p>}
        {error && (
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <p className="text-slate-300">{error}</p>
            <Link href="/partners" className="mt-4 inline-block rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-slate-950">Join the program</Link>
          </div>
        )}

        {referralData && (
          <>
            <div className="mt-8 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-6">
              <p className="text-sm text-slate-400">{referralData.partner.businessName} — your referral link</p>
              <div className="mt-2 flex flex-wrap items-stretch gap-2">
                <p className="min-w-0 flex-1 select-all break-all rounded-lg bg-slate-900 px-4 py-3 font-mono text-lg text-emerald-300">
                  settleinpeace.com{referralData.partner.referralPath}
                </p>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`shrink-0 rounded-lg px-5 font-semibold transition-colors ${
                    copied
                      ? 'border border-emerald-500 bg-emerald-950/60 text-emerald-300'
                      : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  }`}
                >
                  {copied ? 'Copied ✓' : 'Copy link'}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Share this link with customers credit turned away — when they sign up through it, they attach to your pipeline automatically.
              </p>
            </div>

            {subActive === false && (
              <div className="mt-8 rounded-xl border border-amber-700/60 bg-amber-950/30 p-8 text-center">
                <h2 className="text-2xl font-bold text-slate-100">See how your referrals are doing</h2>
                <p className="mx-auto mt-3 max-w-xl text-slate-300">
                  Your link is live — share it now. When you subscribe, this dashboard shows every consented customer's recovery milestones the moment they happen, so you know exactly when to call them back.
                </p>
                <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
                  Flat monthly subscription. Cancel anytime. Never per referral.
                </p>
                <button
                  type="button"
                  onClick={handleSubscribe}
                  disabled={subscribing}
                  className="mt-6 rounded-lg bg-emerald-500 px-8 py-3 font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
                >
                  {subscribing ? 'Opening checkout…' : 'Subscribe and unlock'}
                </button>
              </div>
            )}

            {subActive === true && stats && (
            <>
            <div className="mt-6 grid grid-cols-2 gap-4 text-center lg:grid-cols-5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-3xl font-bold text-slate-100">{stats.totalReferrals}</p>
                <p className="text-xs text-slate-400">Total referrals</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-3xl font-bold text-slate-100">{stats.sharingProgress}</p>
                <p className="text-xs text-slate-400">Sharing progress</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-3xl font-bold text-slate-100">{stats.active}</p>
                <p className="text-xs text-slate-400">Active · 90d</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-3xl font-bold text-slate-100">{stats.milestonesThisMonth}</p>
                <p className="text-xs text-slate-400">Milestones this month</p>
              </div>
              <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-4">
                <p className="text-3xl font-bold text-emerald-300">{stats.reengageAlerts30d}</p>
                <p className="text-xs text-slate-400">Re-engage alerts · 30d</p>
              </div>
            </div>

            <section className="mt-10">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Re-engage now</h2>
                <p className="text-xs text-slate-500">Last 30 days · newest first</p>
              </div>
              {alerts.length === 0 ? (
                <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 text-slate-400">
                  No fresh milestone alerts yet. When a consented customer completes a recovery step, it lands here.
                </div>
              ) : (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {alerts.map((alert, index) => (
                    <article key={`${alert.referralId}-${alert.type}-${alert.at}-${index}`} className={`rounded-xl border p-5 ${alertTone(alert.type)}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm uppercase tracking-wide text-slate-400">{alert.action}</p>
                          <h3 className="mt-1 text-lg font-semibold text-slate-100">{alert.displayName}</h3>
                        </div>
                        <time className="text-xs text-slate-500">{new Date(alert.at).toLocaleDateString()}</time>
                      </div>
                      <p className="mt-3 text-sm">{milestoneLabel(alert)}</p>
                      <p className="mt-2 text-xs text-slate-500">Milestone status only — no score, balance, report, or account detail is available.</p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-10">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Consented referrals</h2>
                <p className="text-xs text-slate-500">{stats.anonymous} customer{stats.anonymous === 1 ? '' : 's'} staying private</p>
              </div>
              {referralData.referrals.length === 0 ? (
                <p className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 text-slate-400">
                  Nobody sharing progress yet — share your link. Customers choose whether to share milestones with you when they link their account, and can revoke that choice anytime.
                </p>
              ) : (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-800">
                  {referralData.referrals.map((referral) => (
                    <article key={referral.referralId} className="border-b border-slate-800 bg-slate-900/60 p-5 last:border-b-0">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-medium text-slate-100">{referral.displayName}</h3>
                          <p className="text-xs text-slate-500">referred {new Date(referral.since).toLocaleDateString()}</p>
                        </div>
                        <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
                          {referral.milestones.length} milestone{referral.milestones.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      {referral.milestones.length ? (
                        <ol className="mt-4 flex flex-wrap gap-2">
                          {referral.milestones.map((milestone, index) => (
                            <li key={`${milestone.type}-${milestone.at}-${index}`} className="rounded-full border border-slate-700 bg-slate-950/70 px-3 py-1 text-xs text-slate-300">
                              {milestoneLabel(milestone)} · {new Date(milestone.at).toLocaleDateString()}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="mt-4 text-sm text-slate-500">Signed up — no recovery milestones yet.</p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <p className="mt-8 text-xs text-slate-500">
              You see first names (when provided) and milestone status only for customers who explicitly consented to share progress. You never see credit reports, scores, balances, creditor names, or account details. Milestones are not a promise that credit will improve or that a purchase will qualify.
            </p>
            </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAuthenticatedApi } from '@/lib/api';

interface Offer {
  id: string;
  issuer: string;
  productName: string;
  type: 'personal' | 'business';
  network: string;
  prequalUrl: string | null;
  bureauPull: string;
  secured: boolean;
  annualFeeText: string | null;
  creditTier: string;
  descriptor: string | null;
  inStack: boolean;
  stackStatus: string | null;
}
interface Catalog {
  offers: Offer[];
  stackCount: number;
  stackLimit: number;
}
interface PlanCard {
  offerId: string;
  issuer: string;
  productName: string;
  type: string;
  prequalUrl: string | null;
  stackItemId: string;
}
interface PlanWave {
  wave: number;
  label: string;
  applyBy: string | null;
  cards: PlanCard[];
}

export default function CardStackPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [plan, setPlan] = useState<{ waves: PlanWave[]; note: string | null } | null>(null);
  const [tab, setTab] = useState<'personal' | 'business'>('personal');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  async function refresh() {
    const api = getAuthenticatedApi();
    const [cat, pl] = await Promise.all([
      api<Catalog>('/card-offers/catalog'),
      api<{ waves: PlanWave[]; note: string | null }>('/card-offers/stack/plan').catch(() => null),
    ]);
    setCatalog(cat);
    setPlan(pl);
  }

  useEffect(() => {
    refresh()
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, []);

  async function toggle(offer: Offer) {
    setBusy(offer.id);
    try {
      const api = getAuthenticatedApi();
      if (offer.inStack) {
        await api(`/card-offers/stack/${offer.id}`, { method: 'DELETE' });
      } else {
        await api(`/card-offers/stack/${offer.id}`, { method: 'POST' });
      }
      await refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }

  async function clickOut(offerId: string, kind: 'apply' | 'prequal') {
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ url: string }>(`/card-offers/${offerId}/click`, {
        method: 'POST',
        body: JSON.stringify({ kind }),
      });
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  const offers = (catalog?.offers || []).filter((o) => o.type === tab);
  const count = catalog?.stackCount ?? 0;
  const limit = catalog?.stackLimit ?? 10;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <nav className="text-xs text-zinc-500"><Link href="/dashboard" className="hover:text-blue-600">Dashboard</Link> / Card Stack</nav>
      <h1 className="mt-2 text-2xl font-bold text-zinc-950">Build your card stack</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
        Pick up to {limit} cards — the stack sequences your applications over time instead of firing them all at once.
        A burst of simultaneous hard inquiries costs score points and can trigger automatic denials, so the plan never applies to more than 2 at once.
      </p>
      <p className="mt-2 max-w-2xl text-xs leading-5 text-zinc-500">
        Settle may earn a commission from some card links on this page — that never changes the terms you are offered, and we never claim approval odds or outcomes. Review each issuer&rsquo;s current rates and fees on their site before applying.
      </p>

      {loading ? <p className="mt-8 text-sm text-zinc-500">Loading catalog…</p> : null}
      {error ? <p className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      {catalog ? (
        <>
          <div className="mt-6 flex items-center justify-between">
            <div className="flex gap-2">
              {(['personal', 'business'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${tab === t ? 'bg-blue-600 text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'}`}
                >
                  {t === 'personal' ? 'Personal' : 'Business'}
                </button>
              ))}
            </div>
            <p className="text-sm font-semibold text-zinc-700">
              Stack: <span className={count >= limit ? 'text-red-600' : 'text-blue-700'}>{count}/{limit}</span>
            </p>
          </div>

          {offers.length ? (
            <div className="mt-4 divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white shadow-sm">
              {offers.map((o) => (
                <div key={o.id} className="flex items-start justify-between gap-4 px-4 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-zinc-900">{o.productName}</p>
                      {o.secured ? <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-600">secured</span> : null}
                      {o.creditTier === 'rebuilding' ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">rebuilding credit</span> : null}
                    </div>
                    <p className="text-xs text-zinc-500">{o.issuer}{o.annualFeeText ? ` · ${o.annualFeeText}` : ''}{o.bureauPull !== 'unknown' ? ` · typically pulls ${o.bureauPull}` : ''}</p>
                    {o.descriptor ? <p className="mt-1 text-xs leading-5 text-zinc-600">{o.descriptor}</p> : null}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {o.inStack ? (
                        <>
                          <button
                            onClick={() => clickOut(o.id, 'apply')}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                          >
                            Apply on issuer site →
                          </button>
                          {o.prequalUrl ? (
                            <button
                              onClick={() => clickOut(o.id, 'prequal')}
                              className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                            >
                              Pre-qualify first (soft pull)
                            </button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                    {o.inStack ? (
                      <p className="mt-2 max-w-xl text-[11px] leading-4 text-zinc-500">
                        <strong className="font-bold text-zinc-700">Paid partner disclosure:</strong> Settle may earn a commission if you click, sign up, or apply. Approval, rates, fees, and credit outcomes are controlled by {o.issuer} and are never guaranteed.
                      </p>
                    ) : null}
                  </div>
                  <button
                    onClick={() => toggle(o)}
                    disabled={busy === o.id || (!o.inStack && count >= limit)}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                      o.inStack ? 'bg-red-50 text-red-700 hover:bg-red-100' : 'bg-zinc-900 text-white hover:bg-zinc-700'
                    }`}
                  >
                    {o.inStack ? 'Remove' : count >= limit ? 'Stack full' : '+ Add to stack'}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center">
              <p className="text-sm text-zinc-600">
                The {tab} catalog is being filled — card programs go live here as affiliate network approvals land.
              </p>
            </div>
          )}

          {plan && plan.waves.length ? (
            <section className="mt-8">
              <h2 className="font-bold text-zinc-900">Your sequenced application plan</h2>
              {plan.note ? <p className="mt-1 text-xs leading-5 text-zinc-500">{plan.note}</p> : null}
              <div className="mt-3 space-y-3">
                {plan.waves.map((w) => (
                  <div key={w.wave} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                      Wave {w.wave} — {w.label}{w.applyBy ? ` (on or after ${new Date(w.applyBy + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })})` : ''}
                    </p>
                    <div className="mt-2 space-y-1">
                      {w.cards.map((c) => (
                        <div key={c.stackItemId} className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-zinc-900">{c.productName} <span className="font-normal text-zinc-500">· {c.issuer}</span></p>
                          {w.wave === 1 ? (
                            <button onClick={() => clickOut(c.offerId, 'apply')} className="text-xs font-bold text-blue-700 hover:underline">Apply →</button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-zinc-500">
                The sequence is a pacing guide, not a promise of any approval or outcome. If you are pre-qualified by an issuer (a soft pull that does not affect your score), prefer that path before any hard application.
              </p>
            </section>
          ) : null}
        </>
      ) : null}
    </main>
  );
}

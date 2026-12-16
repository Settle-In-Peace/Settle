'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAuthenticatedApi } from '@/lib/api';
import { isUpgradeRequiredError } from '@/components/DisputeProUpsell';

interface Ranked {
  bureau: string;
  score: number | null;
  negatives: number | null;
}
interface Match {
  creditorKey: string;
  displayName: string;
  type: string;
  primary: string;
  share: number;
  confidence: string;
  verifiedSamples: number;
}
interface Personalized {
  ranked: Ranked[];
  strongest: string | null;
  weakest?: string | null;
  matches: Match[];
  avoid?: Match[];
  state: string | null;
}

const BUREAU_LABEL: Record<string, string> = { equifax: 'Equifax', experian: 'Experian', transunion: 'TransUnion' };

export default function LenderMatchPage() {
  const [data, setData] = useState<Personalized | null>(null);
  const [error, setError] = useState('');
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [needsImport, setNeedsImport] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = getAuthenticatedApi();
    api<Personalized>('/lender-pulls/personalized')
      .then(setData)
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (isUpgradeRequiredError(err)) setUpgradeRequired(true);
        else if (msg.includes('Import a credit report')) setNeedsImport(true);
        else setError(msg);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <nav className="text-xs text-zinc-500"><Link href="/dashboard" className="hover:text-blue-600">Dashboard</Link> / Lender Match</nav>
      <h1 className="mt-2 text-2xl font-bold text-zinc-950">Which lenders pull your strongest bureau?</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
        Your three bureau files differ. Applying to lenders that pull your strongest file gives your application the best honest starting position.
        Estimates are community-sourced — no approval or outcome is guaranteed.
      </p>

      {loading ? <p className="mt-8 text-sm text-zinc-500">Analyzing your bureau files…</p> : null}

      {upgradeRequired ? (
        <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-5">
          <h2 className="font-bold text-blue-950">Personalized matching is part of Dispute Pro</h2>
          <p className="mt-1 text-sm leading-6 text-blue-900">
            The public <Link href="/credit-pulls" className="font-semibold underline">Credit Pulls Database</Link> is free for everyone.
            Dispute Pro — a flat monthly software subscription — reads your imported report and matches lenders to your strongest bureau file.
          </p>
          <Link href="/dashboard/disputes" className="mt-3 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
            View Dispute Pro →
          </Link>
        </div>
      ) : null}

      {needsImport ? (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-bold text-amber-950">Import your credit report first</h2>
          <p className="mt-1 text-sm leading-6 text-amber-900">Personalized matching reads your per-bureau scores and account mix from an imported report.</p>
          <Link href="/dashboard/disputes/import" className="mt-3 inline-block rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700">
            Import report →
          </Link>
        </div>
      ) : null}

      {error && !upgradeRequired && !needsImport ? <p className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      {data ? (
        <div className="mt-6 space-y-6">
          <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-zinc-900">Your bureau files, ranked{data.state ? ` — ${data.state}` : ''}</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {data.ranked.map((r, i) => (
                <div key={r.bureau} className={`rounded-lg border p-3 ${i === 0 ? 'border-emerald-300 bg-emerald-50' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">#{i + 1}{i === 0 ? ' — strongest' : ''}</p>
                  <p className="mt-1 font-bold text-zinc-900">{BUREAU_LABEL[r.bureau]}</p>
                  <p className="mt-0.5 text-sm text-zinc-600">{r.score != null ? `score ${r.score}` : 'score not printed'}{r.negatives != null ? ` · ${r.negatives} negative${r.negatives === 1 ? '' : 's'}` : ''}</p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="font-bold text-zinc-900">
              Lenders observed pulling {data.strongest ? BUREAU_LABEL[data.strongest] : 'your strongest bureau'}{data.state ? ` in ${data.state}` : ''}
            </h2>
            {data.matches.length ? (
              <div className="mt-3 divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white shadow-sm">
                {data.matches.map((m) => (
                  <Link key={m.creditorKey} href={`/credit-pulls/${m.creditorKey}${data.state ? `/${data.state.toLowerCase()}` : ''}`} className="flex items-center justify-between px-4 py-3 hover:bg-blue-50">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">{m.displayName}</p>
                      <p className="text-xs text-zinc-500">{m.type.replace(/_/g, ' ')}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-blue-700">{BUREAU_LABEL[m.primary]} {m.share}%</p>
                      <p className="text-xs text-zinc-500">{m.verifiedSamples > 0 ? `${m.verifiedSamples} verified observations` : 'community estimate'}</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600">
                No lender in the database is primarily observed pulling {data.strongest ? BUREAU_LABEL[data.strongest] : 'that bureau'} yet — the dataset grows with every imported report. Browse the full <Link href="/credit-pulls" className="font-semibold text-blue-700 underline">Credit Pulls Database</Link>.
              </p>
            )}
            <p className="mt-3 text-xs leading-5 text-zinc-500">
              Estimates only — lender pull behavior varies by product and changes over time, and matching does not imply approval odds or any outcome. Verify with the lender before applying.
            </p>
          </section>

          {data.avoid && data.avoid.length > 0 && data.weakest ? (
            <section>
              <h2 className="font-bold text-zinc-900">
                Think twice before these — they pull {BUREAU_LABEL[data.weakest]}, your weakest file{data.state ? ` in ${data.state}` : ''}
              </h2>
              <p className="mt-1 text-sm leading-6 text-zinc-600">
                A hard inquiry here costs you score points on the file most likely to produce a denial or worse terms. If you apply at all, favor the lenders above.
              </p>
              <div className="mt-3 divide-y divide-zinc-100 rounded-xl border border-red-200 bg-white shadow-sm">
                {data.avoid.map((m) => (
                  <div key={m.creditorKey} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">{m.displayName}</p>
                      <p className="text-xs text-zinc-500">{m.type.replace(/_/g, ' ')}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-red-700">{BUREAU_LABEL[m.primary]} {m.share}%</p>
                      <p className="text-xs text-zinc-500">{m.verifiedSamples > 0 ? `${m.verifiedSamples} verified observations` : 'community estimate'}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}

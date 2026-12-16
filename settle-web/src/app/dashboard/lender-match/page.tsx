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
  pullsFrozenBureau?: boolean;
}
interface TimingInquiry {
  creditor: string;
  pulledDate: string;
  bureau: string | null;
  stopsAffectingScore: string;
  dropsOffReport: string;
  stillAffectsScore: boolean;
  monthsUntilScoreRelief: number;
}
interface Timing {
  inquiries: TimingInquiry[];
  activeCount: number;
  nextScoreRelief: string | null;
  windowAssessment: 'clean' | 'light' | 'heavy';
  windowNote: string;
  rateShoppingNote: string;
}
interface Personalized {
  ranked: Ranked[];
  strongest: string | null;
  weakest?: string | null;
  matches: Match[];
  avoid?: Match[];
  state: string | null;
  bureauFreezes?: Record<string, boolean>;
  strongestFrozen?: boolean;
  timing?: Timing | null;
  rematch?: {
    changed: boolean;
    previousStrongest?: string;
    since?: string;
    scoreDeltas?: Record<string, number | null>;
  } | null;
}

const BUREAU_LABEL: Record<string, string> = { equifax: 'Equifax', experian: 'Experian', transunion: 'TransUnion' };

export default function LenderMatchPage() {
  const [data, setData] = useState<Personalized | null>(null);
  const [error, setError] = useState('');
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [needsImport, setNeedsImport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [freezes, setFreezes] = useState<Record<string, boolean>>({});
  const [freezeSaving, setFreezeSaving] = useState('');

  async function toggleFreeze(bureau: string) {
    const next = { ...freezes, [bureau]: !freezes[bureau] };
    setFreezes(next);
    setFreezeSaving(bureau);
    try {
      const api = getAuthenticatedApi();
      await api('/lender-pulls/freeze-preferences', { method: 'PUT', body: JSON.stringify(next) });
    } catch {
      setFreezes(freezes); // revert on failure
    } finally {
      setFreezeSaving('');
    }
  }

  useEffect(() => {
    const api = getAuthenticatedApi();
    api<Personalized>('/lender-pulls/personalized')
      .then((d) => {
        setData(d);
        if (d?.bureauFreezes) setFreezes(d.bureauFreezes);
      })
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
          <h2 className="font-bold text-blue-950">Personalized matching is part of Settle Pro</h2>
          <p className="mt-1 text-sm leading-6 text-blue-900">
            The public <Link href="/credit-pulls" className="font-semibold underline">Credit Pulls Database</Link> is free for everyone.
            Settle Pro — a flat monthly software subscription — reads your imported report and matches lenders to your strongest bureau file.
          </p>
          <Link href="/dashboard/disputes" className="mt-3 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
            View Settle Pro →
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

          {data.strongestFrozen ? (
            <section className="rounded-xl border border-red-300 bg-red-50 p-5 shadow-sm">
              <h2 className="font-bold text-red-900">Your strongest file is frozen</h2>
              <p className="mt-1 text-sm leading-6 text-red-800">
                {data.strongest ? BUREAU_LABEL[data.strongest] : 'That bureau'} is your strongest file, but you marked it frozen — lenders that pull it cannot access it at all, which means automatic denial. Either thaw it before applying, or treat your second-strongest file as your real matching target.
              </p>
            </section>
          ) : null}

          <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-zinc-900">Bureau freezes</h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Mark any bureau you have frozen — matching will warn you when a lender pulls a file lenders cannot access.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(['equifax', 'experian', 'transunion'] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => toggleFreeze(b)}
                  disabled={freezeSaving === b}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                    freezes[b]
                      ? 'bg-sky-600 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  {BUREAU_LABEL[b]} {freezes[b] ? '— frozen' : '— unfrozen'}
                </button>
              ))}
            </div>
          </section>

          {data.rematch ? (
            <section className={`rounded-xl border p-5 shadow-sm ${data.rematch.changed ? 'border-blue-300 bg-blue-50' : 'border-zinc-200 bg-white'}`}>
              <h2 className="font-bold text-zinc-900">
                {data.rematch.changed
                  ? `Your strongest file changed — was ${data.rematch.previousStrongest ? BUREAU_LABEL[data.rematch.previousStrongest] : 'another bureau'}, now ${data.strongest ? BUREAU_LABEL[data.strongest] : ''}`
                  : 'Since your last import'}
              </h2>
              {data.rematch.changed ? (
                <p className="mt-1 text-sm leading-6 text-zinc-700">
                  Your matching strategy updated — the lenders listed below reflect your new strongest file.
                  {data.rematch.since ? ` Compared against your import from ${new Date(data.rematch.since + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.` : ''}
                </p>
              ) : (
                <p className="mt-1 text-sm leading-6 text-zinc-700">
                  Your strongest file is unchanged{data.rematch.since ? ` since ${new Date(data.rematch.since + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : ''} — your matches below still hold.
                </p>
              )}
              {data.rematch.scoreDeltas && Object.values(data.rematch.scoreDeltas).some((v) => v != null) ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {(['experian', 'equifax', 'transunion'] as const).map((b) => {
                    const d = data.rematch?.scoreDeltas?.[b];
                    if (d == null) return null;
                    return (
                      <span key={b} className={`rounded-full px-3 py-1 text-xs font-bold ${d > 0 ? 'bg-emerald-100 text-emerald-800' : d < 0 ? 'bg-red-100 text-red-800' : 'bg-zinc-100 text-zinc-600'}`}>
                        {BUREAU_LABEL[b]} {d > 0 ? '+' : ''}{d}
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          {data.timing ? (
            <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="font-bold text-zinc-900">Application timing</h2>
              <div className={`mt-3 rounded-lg border p-3 ${
                data.timing.windowAssessment === 'clean' ? 'border-emerald-300 bg-emerald-50' :
                data.timing.windowAssessment === 'light' ? 'border-amber-300 bg-amber-50' : 'border-red-300 bg-red-50'
              }`}>
                <p className="text-xs font-bold uppercase tracking-wide text-zinc-600">
                  {data.timing.windowAssessment === 'clean' ? 'Clean window' : data.timing.windowAssessment === 'light' ? 'Light inquiry load' : 'Heavy inquiry load'}
                  {' — '}{data.timing.activeCount} active inquir{data.timing.activeCount === 1 ? 'y' : 'ies'}
                </p>
                <p className="mt-1 text-sm leading-6 text-zinc-700">{data.timing.windowNote}</p>
                {data.timing.nextScoreRelief ? (
                  <p className="mt-1 text-sm text-zinc-700">
                    Next score relief: an inquiry stops counting on <strong>{new Date(data.timing.nextScoreRelief + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>.
                  </p>
                ) : null}
              </div>
              {data.timing.inquiries.length ? (
                <div className="mt-3 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {data.timing.inquiries.slice(0, 8).map((inq, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <p className="text-sm font-semibold text-zinc-900">{inq.creditor}</p>
                        <p className="text-xs text-zinc-500">pulled {new Date(inq.pulledDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}{inq.bureau ? ` · ${BUREAU_LABEL[inq.bureau] || inq.bureau}` : ''}</p>
                      </div>
                      <div className="text-right">
                        {inq.stillAffectsScore ? (
                          <p className="text-xs font-semibold text-amber-700">affects score for ~{inq.monthsUntilScoreRelief} more mo</p>
                        ) : (
                          <p className="text-xs font-semibold text-emerald-700">no longer affects score</p>
                        )}
                        <p className="text-xs text-zinc-500">off report {new Date(inq.dropsOffReport + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              <p className="mt-3 text-xs leading-5 text-zinc-500">{data.timing.rateShoppingNote}</p>
            </section>
          ) : null}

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
                      {m.pullsFrozenBureau ? (
                        <p className="text-xs font-bold text-red-600">frozen — thaw before applying</p>
                      ) : (
                        <p className="text-xs text-zinc-500">{m.verifiedSamples > 0 ? `${m.verifiedSamples} verified observations` : 'community estimate'}</p>
                      )}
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
            <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
              <p className="text-sm font-semibold text-blue-950">Ready to apply?</p>
              <p className="mt-1 text-xs leading-5 text-blue-900">
                Build a <Link href="/dashboard/card-stack" className="font-bold underline">card stack</Link> — pick up to 10 cards and the system sequences your applications over time so hard inquiries never fire in a burst.
              </p>
            </div>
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

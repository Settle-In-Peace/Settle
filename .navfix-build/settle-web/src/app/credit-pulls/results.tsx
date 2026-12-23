import { BUREAU_LABEL, confidenceLabel, LookupResult } from './lib';

/** Shared result rendering for lender and lender+state pages. Server component. */
export function PullResults({ result, stateLabel }: { result: LookupResult; stateLabel?: string }) {
  const where = stateLabel ? ` in ${stateLabel}` : '';
  return (
    <div className="mt-6">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-700">{confidenceLabel(result)}</p>
        {result.primary ? (
          <p className="mt-2 text-2xl font-bold text-zinc-950">
            {result.lenderName} mostly pulls <span className="text-blue-700">{BUREAU_LABEL[result.primary]}</span>{where}
          </p>
        ) : (
          <p className="mt-2 text-2xl font-bold text-zinc-950">Not enough data yet{where}</p>
        )}
        <div className="mt-4 space-y-2">
          {result.pulls.map((p) => (
            <div key={p.bureau} className="flex items-center gap-3">
              <span className="w-24 text-sm font-medium text-zinc-700">{BUREAU_LABEL[p.bureau]}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-zinc-100">
                <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.max(4, p.share)}%` }} />
              </div>
              <span className="w-10 text-right text-sm font-bold text-zinc-800">{p.share}%</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-5 text-zinc-500">
          {result.verifiedSamples > 0
            ? `Based on ${result.verifiedSamples} verified credit-report observation${result.verifiedSamples === 1 ? '' : 's'}${result.samples > result.verifiedSamples ? ` plus community research (${result.samples} total data points)` : ''}.`
            : `Based on published community research so far — verified observations are added as consumers import reports.`}
          {result.lastObserved ? ` Most recent observation: ${result.lastObserved}.` : ''}
        </p>
      </div>
      <p className="mt-3 text-xs leading-5 text-zinc-500">{result.disclaimer}</p>
    </div>
  );
}

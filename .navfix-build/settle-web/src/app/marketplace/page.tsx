import type { Metadata } from 'next';
import Link from 'next/link';
import { API_URL } from '../../lib/apiUrl';
import { throwUnlessLocalApi } from '../../lib/serverApi';
import ComplianceDisclosure from '../../components/ComplianceDisclosure';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Provider Marketplace | Settle In Peace',
  description:
    'Browse the Settle In Peace provider marketplace. Independent partner providers appear here as they enroll.',
  alternates: { canonical: '/marketplace' },
};

interface PublicProvider {
  id: string;
  companyName: string;
  description?: string;
  city?: string;
  statesServed?: string[];
  serviceTypes?: string[];
  avgRating?: number;
  reviewCount?: number;
  bbbRating?: string;
  isAfccMember?: boolean;
  isIapdaMember?: boolean;
  yearsInBusiness?: number;
  website?: string;
}

async function getActiveProviders(): Promise<PublicProvider[]> {
  try {
    const res = await fetch(`${API_URL}/providers`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw new Error(`Provider marketplace lookup failed with ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch (error) {
    throwUnlessLocalApi(error);
    return [];
  }
}

const SERVICE_LABEL: Record<string, string> = {
  debt_settlement: 'Debt settlement',
  debt_consolidation: 'Debt consolidation',
  credit_repair: 'Credit repair',
  bankruptcy: 'Bankruptcy',
  credit_counseling: 'Credit counseling',
};

export default async function MarketplacePage() {
  const providers = await getActiveProviders();

  return (
    <main className="mx-auto max-w-6xl px-4 py-14">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
        Provider Marketplace
      </p>
      <h1 className="mt-2 text-4xl font-bold text-slate-900">
        Debt relief partners
      </h1>
      <p className="mt-4 max-w-2xl text-slate-600">
        Settle In Peace is a marketplace — we connect consumers with independent
        debt-relief providers. Enrolled partners are listed below; contact
        always happens between you and the provider.
      </p>

      {/* Live partners */}
      {providers.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold text-slate-900">Enrolled partners</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {providers.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">{p.companyName}</h3>
                    <p className="mt-0.5 text-sm text-slate-500">
                      {p.city || '—'} · {(p.statesServed ?? []).slice(0, 4).join(' ') || '—'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
                      Partner
                    </span>
                    {!!p.avgRating && (
                      <span className="text-sm font-semibold text-amber-600">
                        ★ {Number(p.avgRating).toFixed(1)}
                      </span>
                    )}
                  </div>
                </div>
                {p.description && (
                  <p className="mt-3 text-sm text-slate-600">{p.description}</p>
                )}
                <p className="mt-3 text-xs leading-5 text-slate-500">
                  Independent provider. Profile details, credentials, and ratings may be provider-reported or publicly sourced and are not guaranteed — verify licensing, fees, complaints, and contract terms before enrolling.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(p.serviceTypes ?? []).map((s) => (
                    <span
                      key={s}
                      className="rounded-full border border-slate-200 px-2.5 py-0.5 text-xs text-slate-600"
                    >
                      {SERVICE_LABEL[s] ?? s.replace(/_/g, ' ')}
                    </span>
                  ))}
                  {p.isAfccMember && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs text-emerald-700">
                      AFCC member
                    </span>
                  )}
                  {p.isIapdaMember && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs text-emerald-700">
                      IAPDA member
                    </span>
                  )}
                </div>
                <Link
                  href={`/compare`}
                  className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Check eligibility
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {providers.length === 0 && (
        <section className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
          <h2 className="text-lg font-bold text-slate-900">Provider enrollment is in progress</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            No debt-settlement providers are enrolled in the marketplace yet. We do not use demo companies or placeholder partner listings — only real providers appear here after enrollment and review.
          </p>
        </section>
      )}

      {/* CTAs */}
      <div className="mt-14 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
          <h2 className="text-lg font-bold text-slate-900">Need debt relief now?</h2>
          <p className="mt-2 text-sm text-slate-600">
            Take the free assessment — we score your situation and notify
            matched providers the moment partners in your state go live.
          </p>
          <Link
            href="/assessment"
            className="mt-4 inline-block rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Start free assessment
          </Link>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold text-slate-900">Are you a provider?</h2>
          <p className="mt-2 text-sm text-slate-600">
            Join the marketplace — get matched, ML-scored leads in the states
            you serve. No shared leads, no pay-per-impression.
          </p>
          <Link
            href="/providers"
            className="mt-4 inline-block rounded-lg border border-emerald-600 px-5 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            Enroll as a provider
          </Link>
        </div>
      </div>

      <div className="mt-10">
        <ComplianceDisclosure />
      </div>
    </main>
  );
}

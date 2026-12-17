import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { API_URL } from '../../../lib/apiUrl';
import { throwUnlessLocalApi } from '../../../lib/serverApi';
import AttorneyContactLinks from './AttorneyContactLinks';

export const revalidate = 3600;

interface Attorney {
  id: string; slug: string; companyName: string; contactName?: string;
  city?: string; statesServed?: string[]; website?: string; phone?: string;
  description?: string; avgRating?: number; featuredTier?: string | null;
  barNumber?: string;
}

async function getAttorney(slug: string): Promise<Attorney | null> {
  try {
    const res = await fetch(`${API_URL}/providers/attorneys/${encodeURIComponent(slug)}`, {
      next: { revalidate: 3600 },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Attorney profile lookup failed with ${res.status}`);
    return res.json();
  } catch (error) {
    throwUnlessLocalApi(error);
    return null;
  }
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
): Promise<Metadata> {
  const { slug } = await params;
  const a = await getAttorney(slug);
  if (!a) return { title: 'Attorney | Settle In Peace' };
  return {
    title: `${a.companyName} — Bankruptcy Attorney${a.city ? ` in ${a.city}` : ''} | Settle In Peace`,
    description: a.description?.slice(0, 155) ?? `${a.companyName} — bankruptcy attorney listing.`,
    alternates: { canonical: `/attorneys/${a.slug}` },
  };
}

export default async function AttorneyProfilePage(
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const a = await getAttorney(slug);
  if (!a) notFound();

  const tierLabel = a.featuredTier === 'exclusive' ? 'Sponsored' : a.featuredTier ? 'Featured' : null;

  return (
    <main className="mx-auto max-w-3xl px-4 py-14">
      <Link href="/attorneys" className="text-sm text-emerald-700 hover:underline">← Attorney directory</Link>
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">{a.companyName}</h1>
            {a.contactName && <p className="mt-1 text-lg text-slate-600">{a.contactName}</p>}
          </div>
          {tierLabel && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-800">
              {tierLabel}
            </span>
          )}
        </div>
        <p className="mt-3 text-slate-600">
          {[a.city, (a.statesServed ?? []).join(', ')].filter(Boolean).join(' · ')}
        </p>
        {!!a.avgRating && <p className="mt-2 font-semibold text-amber-600">★ {Number(a.avgRating).toFixed(1)}</p>}
        {a.barNumber && <p className="mt-2 text-sm text-slate-500">Bar No. {a.barNumber}</p>}
        {a.description && <p className="mt-6 leading-relaxed text-slate-700">{a.description}</p>}
        <AttorneyContactLinks slug={a.slug} website={a.website} phone={a.phone} />
      </div>
      <p className="mt-6 text-xs text-slate-500">
        Listings marked Featured or Sponsored are paid placements. Contact happens directly
        between you and the attorney — Settle In Peace is an advertising venue, not a referral service.
      </p>
    </main>
  );
}

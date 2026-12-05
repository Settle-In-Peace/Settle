import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ReferralAttach from './ReferralAttach';

export const metadata: Metadata = {
  title: 'You were referred — free self-service credit tools | Settle In Peace',
  description:
    'A business you trust referred you here because credit got in the way. Free self-service tools: understand your options, import your credit report, generate your own letters, and follow guided next steps.',
  robots: { index: false },
};

async function getPartner(code: string): Promise<{ businessName: string; vertical: string } | null> {
  const api = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';
  try {
    const res = await fetch(`${api}/referral-partners/track/${encodeURIComponent(code)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

const VERTICAL_CONTEXT: Record<string, string> = {
  auto_dealer: "they couldn't finance you today",
  real_estate: 'credit stood between you and the home',
  mortgage: "your application couldn't go forward yet",
  loan_officer: "your loan application couldn't go forward yet",
  attorney: 'rebuilding after bankruptcy starts now',
  landlord: 'your application was held back by credit',
  lender: "your loan couldn't be approved yet",
  insurance: 'credit is costing you money on premiums',
  home_improvement: "financing couldn't cover your project",
  credit_union: 'they had to say no — this time',
  tax_prep: 'credit obstacles can get in the way of the plans you made at tax time',
  other: 'credit got in the way',
};

export default async function ReferralLandingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const partner = await getPartner(code);
  if (!partner) notFound();
  const context = VERTICAL_CONTEXT[partner.vertical] || VERTICAL_CONTEXT.other;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">You were referred</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight">
          {partner.businessName} sent you here because {context.replace(/'/g, '’')}.
        </h1>
        <p className="mt-6 text-lg text-slate-300">
          Here's the part most people never hear: that doesn't have to be the end of it.
          Settle In Peace is a free, self-service platform that walks you through getting your credit
          life back in order — the same tools professionals use, without their fees. If you choose progress sharing, they can know when you complete
          milestones — never your report, score, balances, or account details.
        </p>

        <div className="mt-10 rounded-xl border border-slate-800 bg-slate-900/60 p-8">
          <h2 className="text-xl font-semibold">What you get — free</h2>
          <ul className="mt-4 space-y-3 text-slate-300">
            <li><span className="text-emerald-400">✓</span> A plain-English menu of every real debt-relief path — nonprofit counseling, hardship programs, validation letters, settlement math, bankruptcy — with honest trade-offs for each</li>
            <li><span className="text-emerald-400">✓</span> Credit-report import: upload your report, and your debts organize themselves</li>
            <li><span className="text-emerald-400">✓</span> Letter generators for the legal rights you already have (validation, cease-communication, hardship) — you print, sign, and mail them yourself</li>
            <li><span className="text-emerald-400">✓</span> A guided path with clear milestones that show the steps you have completed</li>
          </ul>
          <p className="mt-5 text-xs text-slate-500">
            Self-service means you act for yourself — we provide tools and information, not legal or
            financial advice, and nobody can promise a specific score outcome.
          </p>
        </div>

        <ReferralAttach code={code.toUpperCase()} businessName={partner.businessName} />
      </div>
    </main>
  );
}

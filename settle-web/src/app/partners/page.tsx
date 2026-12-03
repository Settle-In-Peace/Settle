import type { Metadata } from 'next';
import PartnerSignup from './PartnerSignup';

export const metadata: Metadata = {
  title: 'Referral Partner Program — Recover Your Declined Customers | Settle In Peace',
  description:
    'Car dealerships, realtors, mortgage brokers, attorneys, landlords, and lenders: refer your credit-declined customers to free self-service credit recovery tools, track their progress, and welcome them back when they are ready to buy.',
  alternates: { canonical: '/partners' },
};

const VERTICALS: { title: string; pain: string; loop: string }[] = [
  {
    title: 'Auto Dealerships',
    pain: 'Every month, credit-declined customers walk off your lot and never come back.',
    loop: 'Hand them your referral link. When their credit recovers, you get the milestone alert — and the sale you already did the work for.',
  },
  {
    title: 'Realtors & Mortgage Brokers',
    pain: 'Denied mortgage applicants disappear — often for years.',
    loop: 'A referred buyer who fixes their credit is a buyer who comes back pre-qualified. You stay in the loop the whole way.',
  },
  {
    title: 'Bankruptcy Attorneys',
    pain: 'Your clients finish their discharge and ask "now what?" — and you have no answer.',
    loop: 'Now you do: post-discharge rebuilding is exactly what the platform walks them through, at no cost to them or you.',
  },
  {
    title: 'Landlords & Property Managers',
    pain: 'Every denied applicant is an empty unit longer — and a renter lost to the building down the street.',
    loop: 'Give denied applicants a path back. When they hit credit-ready, your vacancy is still there waiting.',
  },
  {
    title: 'Lenders & Credit Unions',
    pain: 'Declined loan applicants remember the rejection, not the institution.',
    loop: 'A referral is a reason to come back to YOU when they qualify — turning a denial into a future member.',
  },
  {
    title: 'Solar & Home Improvement',
    pain: 'Financing declines kill big-ticket jobs at the kitchen table.',
    loop: 'The project they wanted is still wanted. Get alerted the moment they can fund it.',
  },
];

export default function PartnersPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Referral Partner Program</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">
          Your declined customers aren&apos;t dead leads.{' '}
          <span className="text-emerald-400">They&apos;re future buyers.</span>
        </h1>
        <p className="mt-6 max-w-3xl text-lg text-slate-300">
          Settle In Peace is a free, self-service credit recovery platform. When you have to say no to a
          customer because of their credit, hand them your referral link instead of a goodbye. They get
          honest tools — letters, relief options, a guided recovery path — at no cost. You get notified
          when they hit the credit-ready milestone. No fees in either direction: your incentive is the
          sale you recover, ours is helping one more person get their life back in order.
        </p>

        <div className="mt-14 grid gap-6 sm:grid-cols-2">
          {VERTICALS.map((v) => (
            <div key={v.title} className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
              <h2 className="text-xl font-semibold text-slate-100">{v.title}</h2>
              <p className="mt-2 text-sm text-slate-400">{v.pain}</p>
              <p className="mt-3 text-sm text-emerald-300/90">{v.loop}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 rounded-xl border border-slate-800 bg-slate-900/60 p-8">
          <h2 className="text-2xl font-semibold">How it works</h2>
          <ol className="mt-4 space-y-3 text-slate-300">
            <li><span className="font-semibold text-emerald-400">1.</span> Sign up free — you get a unique referral code and link (like <code className="text-emerald-300">settleinpeace.com/r/SIP-ABC123</code>).</li>
            <li><span className="font-semibold text-emerald-400">2.</span> Share the link whenever credit forces you to decline someone — text it, print it, QR it at the desk.</li>
            <li><span className="font-semibold text-emerald-400">3.</span> They sign up free, import their credit report, generate their letters, and follow their recovery path — you never touch their private data.</li>
            <li><span className="font-semibold text-emerald-400">4.</span> Your dashboard shows milestone progress for customers who explicitly opt in to sharing it. When someone hits <em>credit-ready</em>, that&apos;s your cue to call them back.</li>
          </ol>
          <p className="mt-5 text-xs text-slate-500">
            Partners never receive credit reports, scores, balances, or account details. Progress
            milestones are shared only with the customer&apos;s explicit consent. Settle In Peace is
            software — customers act for themselves; we don&apos;t promise score increases or specific
            outcomes.
          </p>
        </div>

        <PartnerSignup />
      </div>
    </main>
  );
}

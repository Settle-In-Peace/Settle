import type { Metadata } from 'next';
import PartnerSignup from './PartnerSignup';

export const metadata: Metadata = {
  title: 'Referral Partner Program — Recover Your Declined Customers | Settle In Peace',
  description:
    'Car dealerships, realtors, mortgage brokers, attorneys, landlords, and lenders: refer your credit-declined customers to free self-service credit tools, track consent-shared progress milestones, and re-engage at the right moment.',
  alternates: { canonical: '/partners' },
};

const VERTICALS: { title: string; pain: string; loop: string }[] = [
  {
    title: 'Auto Dealerships',
    pain: 'Every month, credit-declined customers walk off your lot and never come back.',
    loop: 'Hand them your referral link. When they complete a milestone, you get the alert — a chance to re-open the conversation you already started.',
  },
  {
    title: 'Loan Officers, Realtors & Mortgage Brokers',
    pain: 'Denied mortgage applicants disappear — often for years.',
    loop: 'Track milestone progress for applicants who opt in, then re-engage when their self-guided work reaches a useful moment. No outcome promises — just better timing.',
  },
  {
    title: 'Bankruptcy Attorneys',
    pain: 'Your clients finish their discharge and ask "now what?" — and you have no answer.',
    loop: 'Now you do: post-discharge rebuilding is exactly what the platform walks them through, at no cost to them or you.',
  },
  {
    title: 'Landlords & Property Managers',
    pain: 'Every denied applicant is an empty unit longer — and a renter lost to the building down the street.',
    loop: 'Give denied applicants a path back. When they complete meaningful milestones, you have a timely reason to check back in.',
  },
  {
    title: 'Lenders & Credit Unions',
    pain: 'Declined loan applicants remember the rejection, not the institution.',
    loop: 'A referral is a reason to come back to YOU after they make progress — turning a denial into a continuing relationship.',
  },
  {
    title: 'Solar & Home Improvement',
    pain: 'Financing declines kill big-ticket jobs at the kitchen table.',
    loop: 'The project they wanted is still wanted. Milestone alerts tell you when it is worth checking back in — without promising approval.',
  },
  {
    title: 'Tax Preparation',
    pain: 'Clients talk about credit goals every spring, then disappear after filing season.',
    loop: 'Give them a self-service next step and keep a consent-based progress pipeline instead of a one-time conversation.',
  },
];

export default function PartnersPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Referral Partner Program</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">
          Your declined customers are a pipeline,{' '}
          <span className="text-emerald-400">not a graveyard.</span>
        </h1>
        <p className="mt-6 max-w-3xl text-lg text-slate-300">
          Settle In Peace is a free, self-service credit tools platform. When you have to say no to a
          customer because of their credit, hand them your referral link instead of a goodbye. They get
          honest tools — letters, relief options, guided next steps — at no cost. You get notified
          when consented customers complete progress milestones — a pipeline-intelligence signal, not a credit
          outcome promise. No fees in either direction: your incentive is the chance to re-engage at the
          right moment, ours is helping one more person get their life back in order.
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
            <li><span className="font-semibold text-emerald-400">4.</span> Your dashboard shows milestone progress for customers who explicitly opt in to sharing it. When someone completes a meaningful milestone — report imported, monitoring active, dispute round completed, or items deleted — that&apos;s your cue to check in.</li>
          </ol>
          <p className="mt-5 text-xs text-slate-500">
            Partners never receive credit reports, scores, balances, or account details. Progress
            milestones are shared only with the customer&apos;s explicit consent. There are no per-lead
            or per-referral payments for regulated services; the value exchange is pipeline visibility.
            Settle In Peace is software — customers act for themselves; we don&apos;t promise score increases,
            deletions, approvals, or specific outcomes.
          </p>
        </div>

        <PartnerSignup />
      </div>
    </main>
  );
}

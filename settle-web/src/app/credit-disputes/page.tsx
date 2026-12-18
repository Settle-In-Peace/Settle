import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Credit Dispute Letter Software — Analyze, Review, Send Yourself | Settle In Peace',
  description:
    'Free consumer-directed software that analyzes negative credit-report items and drafts factual dispute, method-of-verification, goodwill, and settlement-deletion letters for you to review and send yourself.',
  alternates: { canonical: '/credit-disputes' },
};

const steps = [
  {
    title: 'Build the inventory',
    body: 'Import a credit report or enter items manually. The software organizes collections, charge-offs, late payments, medical items, inquiries, and public records by furnisher, bureau, balance, and date.',
  },
  {
    title: 'Review the recommended strategy',
    body: 'Each item receives rule-based reason codes and a plain-English explanation: factual accuracy dispute, goodwill request, or written settlement-and-deletion proposal when appropriate.',
  },
  {
    title: 'Generate your packet',
    body: 'The software drafts bureau-specific FCRA §611 letters, round-two method-of-verification requests, escalation letters, goodwill letters, and negotiation letters using the facts you provide.',
  },
  {
    title: 'You review and send',
    body: 'Nothing is sent for you in phase one. Print the packet, check every fact, sign each letter, mail it yourself by certified mail, and keep every receipt.',
  },
  {
    title: 'Track the clock',
    body: 'When you mark a round as mailed, the dashboard tracks the 30-day investigation period plus a five-day mail allowance and gives you a place to record the response.',
  },
];

export default function CreditDisputesPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
        <nav className="mb-8 text-sm text-zinc-500 dark:text-zinc-400">
          <Link href="/" className="hover:text-blue-600 dark:hover:text-blue-400">Home</Link>
          <span className="mx-2">/</span>
          <span className="text-zinc-700 dark:text-zinc-300">Credit disputes</span>
        </nav>

        <header className="mb-12 max-w-4xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">Free consumer-directed software</p>
          <h1 className="mt-3 text-4xl font-black leading-tight text-black dark:text-white sm:text-5xl">
            Analyze questionable credit-report items and draft dispute letters you control.
          </h1>
          <p className="mt-5 text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            Settle In Peace is software that organizes negative items, explains possible dispute strategies, and drafts correspondence for your review. You decide whether each statement is accurate, print the letters, and send them yourself. We do not promise deletions, score changes, or any particular outcome.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/dashboard/disputes" className="rounded-lg bg-blue-600 px-5 py-3 text-center text-sm font-bold text-white hover:bg-blue-700">
              Open the dispute workspace
            </Link>
            <Link href="/report-import" className="rounded-lg border border-zinc-300 px-5 py-3 text-center text-sm font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900">
              Import a credit report
            </Link>
          </div>
        </header>

        <section className="mb-12 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm leading-7 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
          <h2 className="text-base font-bold">Important consumer information</h2>
          <p className="mt-2">
            This is educational software, not legal advice and not a credit-repair service. Federal law gives you the right to dispute inaccurate or incomplete information with consumer reporting agencies yourself. Accurate, timely negative information generally may remain on a consumer report even if it is disputed. No company or software can truthfully promise a deletion, a score increase, or a particular result.
          </p>
        </section>

        <section className="mb-14">
          <h2 className="text-2xl font-bold text-black dark:text-white">How the workflow works</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {steps.map((step, index) => (
              <article key={step.title} className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{index + 1}</div>
                <h3 className="mt-4 font-semibold text-black dark:text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{step.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mb-14 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-zinc-50 p-6 dark:bg-zinc-900">
            <h2 className="text-xl font-bold text-black dark:text-white">What the letter ladder includes</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              <li><strong className="text-black dark:text-white">Round 1:</strong> FCRA §611 bureau disputes with item-specific data-field challenges and current Equifax, Experian, and TransUnion mailing addresses.</li>
              <li><strong className="text-black dark:text-white">Round 2:</strong> method-of-verification requests under FCRA §611(a)(7) when a bureau verifies without meaningful explanation.</li>
              <li><strong className="text-black dark:text-white">Round 3+:</strong> escalation letters that document prior disputes and accurately describe possible CFPB complaint or attorney-consultation next steps.</li>
              <li><strong className="text-black dark:text-white">Furnisher letters:</strong> goodwill requests for isolated late payments and written settlement-and-deletion proposals for collections when you choose that strategy.</li>
            </ul>
          </div>
          <div className="rounded-2xl bg-zinc-50 p-6 dark:bg-zinc-900">
            <h2 className="text-xl font-bold text-black dark:text-white">Your responsibilities</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              <li>Read every letter and correct anything inaccurate before sending it.</li>
              <li>Do not dispute information you know is accurate and verifiable.</li>
              <li>Send letters yourself and keep certified-mail receipts, report copies, and responses.</li>
              <li>Consult a licensed consumer-law attorney if you need legal advice or believe your rights were violated.</li>
            </ul>
          </div>
        </section>

        <section className="mb-14 rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800">
          <h2 className="text-xl font-bold text-black dark:text-white">Data and privacy</h2>
          <p className="mt-3 text-sm leading-7 text-zinc-600 dark:text-zinc-400">
            Generated letters and item outcomes are stored in your account so the round tracker can show deadlines and let you print or export your own records later. Report PDF text extraction happens in the browser; the parsing workflow stores extracted tradeline data, not the original PDF text. Do not enter more sensitive information than a letter requires.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-black dark:text-white">Dealing with a specific collector?</h2>
          <p className="mt-3 text-sm leading-7 text-zinc-600 dark:text-zinc-400">
            Read our plain-English guides to the largest national debt collectors and debt buyers — who
            they are, what they collect, and the accuracy questions that apply to each — or check the{' '}
            <Link href="/statute-of-limitations" className="text-blue-600 dark:text-blue-400 underline">
              statute of limitations on debt in your state
            </Link>
            .
          </p>
          <Link href="/collectors" className="mt-3 inline-block rounded-lg border border-blue-600 px-4 py-2 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950">
            Browse collector dispute guides →
          </Link>
        </section>

        <section className="rounded-2xl bg-gradient-to-br from-blue-600 to-blue-900 p-8 text-white">
          <h2 className="text-2xl font-black">Ready to organize your dispute inventory?</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-50">
            Start with an imported report or add an item manually. The workspace will show the strategy recommendation and the reason behind it before anything is drafted.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Link href="/dashboard/disputes" className="rounded-lg bg-white px-5 py-3 text-center text-sm font-bold text-blue-700 hover:bg-blue-50">Open workspace</Link>
            <Link href="/relief-options" className="rounded-lg border border-white/40 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-white/10">Compare relief options</Link>
          </div>
        </section>
      </div>
    </div>
  );
}

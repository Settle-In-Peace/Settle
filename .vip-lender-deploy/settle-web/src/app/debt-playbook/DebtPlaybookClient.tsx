'use client';

import { useState } from 'react';
import Link from 'next/link';
import { API_URL } from '@/lib/apiUrl';

const chapters = [
  ['01', 'The Avalanche', 'Pay it yourself in the smart order — the cheapest exit that exists if the math fits.'],
  ['02', 'Balance Transfers', '0% APR for 12–21 months — powerful, with one ugly trap at the end.'],
  ['03', 'Consolidation Loans', 'One payment, lower rate — and the #1 failure mode nobody mentions.'],
  ['04', 'Nonprofit DMPs', 'Credit counseling that cuts interest to 6–10% — often confused with settlement, completely different.'],
  ['05', 'Debt Settlement', 'Negotiate the principal down 40–60% — the highest-value option and the industry with the most scams.'],
  ['06', 'Bankruptcy', 'The legal reset — deepest credit impact, but a hard floor you can actually rebuild from.'],
  ['07', 'Doing Nothing', 'The default — and the most expensive option on the list.'],
];

export default function DebtPlaybookClient() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || state === 'sending') return;
    setState('sending');
    try {
      const res = await fetch(`${API_URL}/nurture/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'debt-playbook' }),
      });
      setState(res.ok ? 'done' : 'error');
    } catch {
      setState('error');
    }
  }

  return (
    <section className="relative overflow-hidden bg-[#05060f] py-16 px-4">
      {/* backdrop: radial glows + faint grid */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-indigo-600/15 blur-[120px]" />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(148,163,184,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,.6) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      <div className="relative max-w-5xl mx-auto grid lg:grid-cols-2 gap-12">
        {/* left — chapter index */}
        <div>
          <div className="flex items-center gap-3 mb-3">
            <span className="h-px w-8 bg-blue-500" />
            <p className="font-mono text-xs tracking-[0.3em] text-blue-400 uppercase">
              Field Manual // 07 Modules
            </p>
          </div>
          <h2 className="text-3xl font-black text-white mb-2">What&apos;s inside</h2>
          <p className="text-zinc-400 mb-8">
            7 chapters, ~10 minutes each. No jargon, no sales pitch — just the
            real bill for every door out of debt.
          </p>

          <div className="space-y-3">
            {chapters.map(([n, title, desc]) => (
              <div
                key={n}
                className="group relative rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-sm p-4 transition-all duration-300 hover:border-blue-500/50 hover:bg-blue-500/[0.06] hover:translate-x-1"
              >
                <div className="flex items-start gap-4">
                  <span className="font-mono text-lg font-bold bg-gradient-to-br from-blue-400 to-indigo-500 bg-clip-text text-transparent pt-0.5">
                    {n}
                  </span>
                  <div>
                    <p className="font-bold text-white group-hover:text-blue-300 transition-colors">
                      {title}
                    </p>
                    <p className="text-sm text-zinc-400 leading-relaxed">{desc}</p>
                  </div>
                </div>
                <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-blue-500/0 group-hover:text-blue-500/70 transition-all duration-300">
                  -&gt;
                </span>
              </div>
            ))}
          </div>

          {/* bonus callout — gradient border */}
          <div className="mt-6 rounded-xl p-[1px] bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-400">
            <div className="rounded-[11px] bg-[#0a0d1f] p-4">
              <p className="font-bold text-white mb-1">
                <span className="font-mono text-blue-400 mr-2">+</span>
                Decision grid &amp; trap checklist
              </p>
              <p className="text-sm text-zinc-400">
                Match your situation to the right door — and the 5 phrases that
                mean hang up immediately.
              </p>
            </div>
          </div>
        </div>

        {/* right — capture card */}
        <div className="lg:pl-4">
          <div className="sticky top-8">
            <div className="rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/60 via-indigo-500/30 to-transparent shadow-[0_0_60px_-15px_rgba(59,130,246,0.4)]">
              <div className="rounded-[15px] bg-[#0a0d1f]/95 backdrop-blur p-6 sm:p-8">
                {state === 'done' ? (
                  <div className="text-center">
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 mb-5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="font-mono text-xs text-emerald-400 tracking-wider">
                        TRANSMISSION SENT
                      </span>
                    </div>
                    <h2 className="text-2xl font-black text-white mb-3">
                      It&apos;s on the way to your inbox
                    </h2>
                    <p className="text-zinc-400 mb-6">
                      Check <strong className="text-white">{email}</strong> — your
                      Playbook link is in the email we just sent. Or grab it
                      directly:
                    </p>
                    <a
                      href="/debt-relief-playbook.pdf"
                      className="inline-block w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold py-3 px-6 rounded-xl transition shadow-[0_0_30px_-8px_rgba(59,130,246,0.6)]"
                    >
                      Download the Playbook (PDF)
                    </a>
                    <p className="text-sm text-zinc-500 mt-6">
                      Ready for your numbers?{' '}
                      <Link href="/debt-snapshot" className="text-blue-400 font-semibold hover:text-blue-300">
                        Run a free debt snapshot
                      </Link>{' '}
                      or{' '}
                      <Link href="/assessment" className="text-blue-400 font-semibold hover:text-blue-300">
                        take the 4-minute assessment
                      </Link>
                      .
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 mb-5">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                      <span className="font-mono text-xs text-blue-400 tracking-wider">
                        FREE INSTANT ACCESS
                      </span>
                    </div>
                    <h2 className="text-2xl font-black text-white mb-3">
                      Get the free Playbook
                    </h2>
                    <p className="text-zinc-400 mb-6">
                      Enter your email and we&apos;ll send it over instantly —
                      plus a free 7-day course on the laws, traps, and scripts
                      that protect people in debt. Unsubscribe anytime.
                    </p>
                    <form onSubmit={submit} className="space-y-4">
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/60 focus:border-blue-500/60 transition"
                      />
                      <button
                        type="submit"
                        disabled={state === 'sending'}
                        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 text-white font-bold py-3 px-6 rounded-xl transition shadow-[0_0_30px_-8px_rgba(59,130,246,0.6)]"
                      >
                        {state === 'sending' ? 'Transmitting…' : 'Send me the Playbook'}
                      </button>
                    </form>
                    {state === 'error' && (
                      <p className="text-sm text-red-400 mt-3">
                        Something went wrong — try again in a moment.
                      </p>
                    )}
                    <p className="text-xs text-zinc-500 mt-4 leading-relaxed">
                      Educational information, not legal or financial advice. We
                      email you the guide and a short course — nothing is sold,
                      and you can unsubscribe in one click.
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

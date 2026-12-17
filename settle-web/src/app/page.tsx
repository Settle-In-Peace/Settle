import Link from 'next/link';
import type { Metadata } from 'next';
import ComplianceDisclosure from '../components/ComplianceDisclosure';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

const PAIN_LINES = [
  'Why did my score drop overnight?',
  'Where did this collection even come from?',
  'Why does each bureau show a different balance?',
  'Denied again — is it that old charge-off?',
  'Who do I even call about this?',
  "I've been paying for years and my report still says late.",
];

const FEATURES = [
  {
    tag: 'SI ANALYSIS',
    title: 'Every tradeline, flagged and explained',
    desc: 'Import a credit report and SI extracts every account — then flags collections, charge-offs, late payments, inquiries, and public records with reason codes and a plain-English explanation of why each item may be worth challenging.',
    bullets: ['Field-level flags: balances, dates, status, furnisher', 'Strategy recommendation per item — factual dispute, goodwill, or settlement-deletion', 'Nothing disputed that you say is accurate'],
  },
  {
    tag: 'LETTER ENGINE',
    title: 'Bureau-specific letters, round by round',
    desc: 'The engine drafts correspondence built on the FCRA: §611 accuracy disputes for round one, §611(a)(7) method-of-verification requests for round two, escalation letters after that — plus goodwill and settlement-deletion letters for furnishers when you choose them.',
    bullets: ['Metro 2-aware: challenges the specific data fields furnishers report and bureaus must verify', 'Correct Equifax, Experian, and TransUnion addresses built in', 'You read and approve every letter before it exists on paper'],
  },
  {
    tag: 'SPRINT MAIL',
    title: 'Your reviewed packet → printed, stamped, certified',
    desc: 'No printer, no post-office line. Sprint Mail prints your packet, mails it via USPS, and reports delivery tracking back to your dashboard — $12.99 for the first letter and $8.99 for each additional letter in the same packet, only when you send.',
    bullets: ['USPS mailing handled for you', 'Tracking per letter in your dashboard', 'Pay per letter — no shipping subscription'],
  },
  {
    tag: 'TRACKING',
    title: 'The 35-day clock, watched for you',
    desc: 'Mark a round as mailed and the dashboard counts the 30-day investigation window plus mail time, gives you a place to record each outcome, and feeds verified or stale results into the next round.',
    bullets: ['Per-item outcome recording (deleted / verified / updated / no response)', 'Response-deadline countdown per round', 'Optional SMS deadline alerts add-on'],
  },
];

const STEPS = [
  { n: '01', title: 'Import your report', desc: 'Paste or upload a credit report. SI parses every tradeline in seconds — raw report text is never stored.' },
  { n: '02', title: 'Review the flags', desc: 'Each questionable item gets a strategy, reason codes, and a plain-English explanation. You pick what to challenge.' },
  { n: '03', title: 'Generate your packet', desc: 'Bureau-specific letters drafted from the facts in your file. Read each one — nothing prints until you approve.' },
  { n: '04', title: 'Send & track', desc: 'Mail it yourself free, or Sprint Mail it certified — $12.99 for the first letter and $8.99 for each additional letter in the same packet. The dashboard counts the investigation clock.' },
];

const FAQS = [
  {
    q: 'What is SI?',
    a: 'SI is the platform\'s built-in intelligence layer. It parses your imported credit report into structured tradelines, flags items that match known error patterns, recommends a dispute strategy per item, and drafts field-specific letters for your review. It does not make decisions for you — you approve everything.',
  },
  {
    q: 'What is Metro 2?',
    a: 'Metro 2 is the standard data format (published by the CDIA) that furnishers — creditors, collectors, lenders — use to report account data to the credit bureaus. When you dispute, the bureau checks the furnished fields against the furnisher\'s records. Our letters challenge specific data fields — status, balance, dates, furnisher identification — rather than sending a generic complaint.',
  },
  {
    q: 'Is the dispute software really free?',
    a: 'Yes. Importing a report, analyzing items, and generating letters is free — you can print and mail everything yourself at no charge. Optional paid extras: Sprint Mail certified mailing ($12.99 first letter + $8.99 each additional in the same packet), SMS deadline alerts, and third-party credit monitoring.',
  },
  {
    q: 'Do you dispute items for me?',
    a: 'No — and be skeptical of anyone who says they do it "for" you sight unseen. We provide software that analyzes, explains, and drafts. You read each letter, decide it is accurate, sign it, and send it (yourself or via Sprint Mail). You stay in control of every claim.',
  },
  {
    q: 'Will this raise my credit score?',
    a: 'No honest company can promise a score increase or a deletion — and we do not. What we can promise: a systematic way to find questionable items, challenge them field by field, and track every deadline and response. Accurate, timely negative information generally may remain on a report even after a dispute.',
  },
  {
    q: 'What about actual debt, not just credit-report errors?',
    a: 'If the problem is the debt itself rather than reporting errors, the other half of this platform is a debt-relief marketplace — a free assessment that matches your situation to provider options you can compare side by side.',
  },
];

const PORTALS = [
  { title: 'Consumer Login', desc: 'Your disputes, report imports, monitoring, and matches.', href: '/login', cta: 'Log In' },
  { title: 'Provider Portal', desc: 'Matched leads, profile, and credits.', href: '/login', cta: 'Provider Login' },
  { title: 'Sales CRM', desc: 'Outreach pipeline and lead status.', href: '/sales/login', cta: 'Sales Login' },
  { title: 'Admin Dashboard', desc: 'Users, providers, collections, settings.', href: '/login', cta: 'Admin Login' },
];

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen bg-[#05060f] text-zinc-100 font-sans">

      {/* ============================================================
          ANNOUNCEMENT STRIP — disputebeast-style promo banner
          ============================================================ */}
      <Link
        href="/dashboard/credit"
        className="block bg-gradient-to-r from-violet-600 via-fuchsia-600 to-cyan-500 text-center text-xs sm:text-sm font-semibold text-white py-2.5 px-4 hover:opacity-90 transition-opacity"
      >
        New: credit monitoring enrollment is live — plans from $29.90/mo. Track your reports while SI works →
      </Link>

      {/* ============================================================
          HERO — dark, futuristic, DisputeBeast-style AI positioning
          ============================================================ */}
      <section className="relative overflow-hidden">
        {/* grid + glow backdrop */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:44px_44px]" />
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-violet-600/25 rounded-full blur-[120px]" />
        <div className="absolute top-40 -left-40 w-[400px] h-[400px] bg-cyan-500/15 rounded-full blur-[100px]" />
        <div className="absolute bottom-0 right-0 w-[400px] h-[300px] bg-fuchsia-600/15 rounded-full blur-[100px]" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28">
          <div className="grid lg:grid-cols-2 gap-14 items-center">

            {/* Left: pitch */}
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-4 py-1.5 mb-7 text-xs sm:text-sm font-semibold text-cyan-300 tracking-wide">
                <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse" />
                SI-POWERED DISPUTE ENGINE · EARLY ACCESS
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.05] mb-6">
                Your credit report,
                <br />
                <span className="bg-gradient-to-r from-cyan-300 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
                  decoded by SI.
                </span>
              </h1>

              <p className="text-lg sm:text-xl text-zinc-400 mb-8 max-w-xl leading-relaxed">
                Import your report. SI extracts every tradeline, flags questionable items, drafts field-specific dispute letters, and can even put them in certified mail — while you review and approve every word.
              </p>

              <div className="flex flex-col sm:flex-row gap-4 mb-8">
                <Link
                  href="/report-import"
                  className="px-8 py-4 bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-lg font-bold rounded-xl shadow-lg shadow-violet-600/30 hover:shadow-violet-500/50 hover:-translate-y-0.5 transition-all text-center"
                >
                  Scan My Report →
                </Link>
                <Link
                  href="/credit-disputes"
                  className="px-8 py-4 bg-white/5 border border-white/15 text-zinc-200 text-lg font-semibold rounded-xl hover:bg-white/10 hover:border-white/25 transition-all text-center backdrop-blur-sm"
                >
                  How the engine works
                </Link>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-500">
                <span className="flex items-center gap-1.5"><CheckIcon /> Free to start</span>
                <span className="flex items-center gap-1.5"><CheckIcon /> No credit check</span>
                <span className="flex items-center gap-1.5"><CheckIcon /> You approve every letter</span>
                <span className="flex items-center gap-1.5"><CheckIcon /> No outcome promises — ever</span>
              </div>
            </div>

            {/* Right: SI scan preview (illustrative) */}
            <div className="relative">
              <div className="absolute -inset-4 bg-gradient-to-r from-cyan-500/20 via-violet-600/20 to-fuchsia-500/20 rounded-3xl blur-2xl" />
              <div className="relative rounded-2xl border border-white/10 bg-[#0a0c1a]/90 backdrop-blur overflow-hidden shadow-2xl">
                {/* window chrome */}
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10">
                  <span className="w-3 h-3 rounded-full bg-zinc-700" />
                  <span className="w-3 h-3 rounded-full bg-zinc-700" />
                  <span className="w-3 h-3 rounded-full bg-cyan-500/70" />
                  <span className="ml-3 font-mono text-[11px] tracking-widest text-zinc-500">SI // REPORT SCAN</span>
                  <span className="ml-auto font-mono text-[10px] text-cyan-400/80">illustrative</span>
                </div>

                {/* scanline */}
                <div className="relative">
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-cyan-400/15 to-transparent animate-[si-scan_4s_linear_infinite]" />
                  <div className="p-5 font-mono text-[13px] leading-7 space-y-4">
                    <div>
                      <div className="text-zinc-500">$ si parse credit-report.pdf</div>
                      <div className="text-zinc-300">→ 7 tradelines extracted in 1.9s</div>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-1">
                      <div className="text-zinc-400">TRADELINE_04 · MIDLAND COLLECTION</div>
                      <div className="text-zinc-500">balance <span className="text-zinc-300">$1,240</span> · status <span className="text-amber-300">collection</span> · opened <span className="text-zinc-300">2019-03</span></div>
                      <div className="text-rose-300">⚑ flags: balance_unverified, transferred_data, date_mismatch</div>
                      <div className="text-cyan-300">→ strategy: factual_dispute · draft: FCRA-611 → equifax, experian, transunion</div>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-1">
                      <div className="text-zinc-400">TRADELINE_06 · CHARGEOFF — CREDIT ONE</div>
                      <div className="text-rose-300">⚑ flags: stale_reporting, status_conflict</div>
                      <div className="text-cyan-300">→ strategy: factual_dispute · draft: FCRA-611 → all bureaus</div>
                    </div>
                    <div className="text-zinc-500">
                      $ packet ready — awaiting your review<span className="text-cyan-400 animate-[si-blink_1s_steps(1)_infinite]">▊</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          PAIN BUBBLES — "Sound familiar?" (DisputeBeast chat bubbles)
          ============================================================ */}
      <section className="relative py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-400 mb-3">Sound familiar?</p>
          <h2 className="text-3xl sm:text-4xl font-black mb-10">
            Millions of reports contain errors.<br className="hidden sm:block" />{' '}
            <span className="text-zinc-400">Most people never challenge them.</span>
          </h2>
          <div className="grid sm:grid-cols-2 gap-3 mb-10 text-left">
            {PAIN_LINES.map((line, i) => (
              <div
                key={line}
                className={`rounded-2xl px-5 py-4 text-sm border backdrop-blur-sm ${
                  i % 2 === 0
                    ? 'bg-white/5 border-white/10 text-zinc-300 rounded-tl-sm'
                    : 'bg-violet-500/10 border-violet-400/20 text-violet-100 rounded-tr-sm'
                }`}
              >
                “{line}”
              </div>
            ))}
          </div>
          <p className="text-zinc-400 max-w-2xl mx-auto">
            Every one of those has a paper trail. Federal law lets you dispute inaccurate or incomplete items yourself — SI makes that process organized instead of overwhelming.
          </p>
        </div>
      </section>

      {/* ============================================================
          FEATURE ROWS — engine capabilities (DisputeBeast feature cards)
          ============================================================ */}
      <section className="relative py-20 px-4">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-violet-950/20 to-transparent" />
        <div className="relative max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-3">The engine</p>
            <h2 className="text-3xl sm:text-4xl font-black mb-4">
              One pipeline: report → flags → letters → mail → clock
            </h2>
            <p className="text-lg text-zinc-400 max-w-2xl mx-auto">
              Everything a dispute campaign needs, in one dashboard — no spreadsheet, no letter templates, no post-office guesswork.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {FEATURES.map((f) => (
              <article
                key={f.title}
                className="group relative rounded-2xl border border-white/10 bg-white/[0.03] p-7 overflow-hidden hover:border-cyan-400/30 hover:bg-white/[0.05] transition-all"
              >
                <div className="absolute -top-20 -right-20 w-56 h-56 bg-violet-600/10 rounded-full blur-3xl group-hover:bg-cyan-500/15 transition-all" />
                <div className="relative">
                  <span className="font-mono text-[11px] tracking-[0.25em] text-cyan-400">{f.tag}</span>
                  <h3 className="mt-3 text-xl font-bold">{f.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-zinc-400">{f.desc}</p>
                  <ul className="mt-5 space-y-2">
                    {f.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-sm text-zinc-300">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-fuchsia-400 shrink-0" />
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          HOW IT WORKS — 4 steps (DisputeBeast how-it-works)
          ============================================================ */}
      <section className="relative py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-400 mb-3">How it works</p>
            <h2 className="text-3xl sm:text-4xl font-black">From report to mailbox in minutes</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {STEPS.map((s, i) => (
              <div key={s.n} className="relative rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                {i < STEPS.length - 1 && (
                  <div className="hidden lg:block absolute top-10 -right-3 w-6 h-px bg-gradient-to-r from-cyan-400/60 to-transparent" />
                )}
                <div className="font-mono text-3xl font-black bg-gradient-to-r from-cyan-400 to-violet-500 bg-clip-text text-transparent mb-4">
                  {s.n}
                </div>
                <h3 className="font-bold mb-2">{s.title}</h3>
                <p className="text-sm leading-6 text-zinc-400">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-12">
            <Link
              href="/report-import"
              className="inline-block px-10 py-4 bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-lg font-bold rounded-xl shadow-lg shadow-violet-600/30 hover:shadow-violet-500/50 hover:-translate-y-0.5 transition-all"
            >
              Start With a Report Scan →
            </Link>
          </div>
        </div>
      </section>

      {/* ============================================================
          PRICING STRIP — real numbers only (DisputeBeast $49.99 block)
          ============================================================ */}
      <section className="relative py-20 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="relative rounded-3xl border border-white/10 bg-gradient-to-br from-[#0b0d20] to-[#12071c] p-8 sm:p-12 overflow-hidden">
            <div className="absolute -top-24 right-0 w-72 h-72 bg-cyan-500/10 rounded-full blur-3xl" />
            <div className="relative">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-3">Pricing, plainly</p>
              <h2 className="text-3xl sm:text-4xl font-black mb-8">
                Free software. Pay only for postage and monitoring.
              </h2>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                  <div className="font-mono text-xs tracking-widest text-zinc-500 mb-2">DISPUTE SOFTWARE</div>
                  <div className="text-3xl font-black mb-2">$0</div>
                  <p className="text-sm text-zinc-400">Report analysis, item flags, letter generation, self-mail packet — free. You review and send.</p>
                </div>
                <div className="rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.06] p-6">
                  <div className="font-mono text-xs tracking-widest text-cyan-300 mb-2">SPRINT MAIL</div>
                  <div className="text-3xl font-black mb-2">$12.99<span className="text-base font-semibold text-zinc-400"> first letter</span></div>
                  <p className="text-sm text-zinc-400">Printed, mailed via USPS, tracked to your dashboard. Each additional letter in the same packet is $8.99 — pay only when you send.</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                  <div className="font-mono text-xs tracking-widest text-zinc-500 mb-2">CREDIT MONITORING</div>
                  <div className="text-3xl font-black mb-2">$29.90<span className="text-base font-semibold text-zinc-400">/mo</span></div>
                  <p className="text-sm text-zinc-400">Plans from $29.90/mo unless you cancel — provided and billed by MyFreeScoreNow. Optional; required only for live score tracking.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          METRO 2 EXPLAINER — the field-level angle
          ============================================================ */}
      <section className="relative py-20 px-4">
        <div className="max-w-4xl mx-auto grid lg:grid-cols-[1fr_1.2fr] gap-10 items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-400 mb-3">Why field-level matters</p>
            <h2 className="text-3xl sm:text-4xl font-black mb-4">
              Built for how furnishers actually report: Metro&nbsp;2.
            </h2>
            <p className="text-zinc-400 leading-7">
              Creditors and collectors report your data to the bureaus in Metro&nbsp;2 — the CDIA&apos;s fixed industry format. A generic &quot;this isn&apos;t mine&quot; letter does not identify much; a dispute that names the exact fields under challenge makes the specific data point clear.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 font-mono text-[13px] leading-7">
            <div className="text-zinc-500 mb-2">{'// what each SI-drafted letter challenges'}</div>
            {[
              ['status', 'account status & condition codes'],
              ['balance', 'reported balance vs. furnisher records'],
              ['dates', 'opened, reported, first-delinquency dates'],
              ['history', 'payment history completeness'],
              ['furnisher', 'identification of who is furnishing'],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <span className="text-cyan-300 w-20 shrink-0">{k}:</span>
                <span className="text-zinc-400">&quot;{v}&quot;</span>
              </div>
            ))}
            <div className="text-zinc-500 mt-3">{'// unverifiable or inaccurate information must be corrected or deleted — 15 U.S.C. §1681i'}</div>
          </div>
        </div>
      </section>

      {/* ============================================================
          HONESTY BLOCK — no fake testimonials (early access framing)
          ============================================================ */}
      <section className="relative py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-1.5 mb-6 text-sm font-semibold text-emerald-300">
            <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
            We just launched — here&apos;s our honesty pledge
          </div>
          <h2 className="text-3xl sm:text-4xl font-black mb-5">No fake reviews. No score promises. No pressure.</h2>
          <p className="text-lg text-zinc-400 max-w-2xl mx-auto mb-10">
            You won&apos;t find invented star ratings or &quot;users increased their score 120 points&quot; claims here. What you will find: software that shows its work — every flag comes with the reason behind it, and every letter exists for your approval before it ships.
          </p>
          <div className="grid sm:grid-cols-3 gap-4 text-left">
            {[
              { t: 'Transparent mechanics', d: 'Reason codes on every flag. You see exactly why SI recommends each strategy before anything is drafted.' },
              { t: 'You stay the sender', d: 'Letters go out under your name with your review. We never claim outcomes we cannot control.' },
              { t: 'Delete anytime', d: 'Your data is yours — export your records and delete your account whenever you want.' },
            ].map((c) => (
              <div key={c.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <h3 className="font-bold text-sm mb-2">{c.t}</h3>
                <p className="text-xs leading-5 text-zinc-500">{c.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          DEBT-RELIEF BRIDGE — the marketplace half of the platform
          ============================================================ */}
      <section className="relative py-20 px-4">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-950/15 to-transparent" />
        <div className="relative max-w-5xl mx-auto grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-3">Different problem? Different tool.</p>
            <h2 className="text-3xl sm:text-4xl font-black mb-4">
              Errors are one thing. Actual debt is another.
            </h2>
            <p className="text-zinc-400 leading-7 mb-6">
              If your report is accurate but the balances are crushing you, Settle In Peace is also a debt-relief marketplace: a free 2-minute assessment that matches your situation to provider options — fees, timelines, and terms compared side by side.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                href="/assessment"
                className="px-7 py-3.5 bg-white/5 border border-white/15 text-zinc-100 font-semibold rounded-xl hover:bg-white/10 hover:border-white/25 transition-all text-center"
              >
                Take the Free Assessment →
              </Link>
              <Link
                href="/relief-options"
                className="px-7 py-3.5 text-zinc-400 font-semibold rounded-xl hover:text-zinc-200 transition-colors text-center"
              >
                Compare relief options
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { k: '7 questions', v: 'No SSN, no credit check, no obligation' },
              { k: 'Side-by-side', v: 'Provider fees and timelines compared' },
              { k: 'You choose', v: 'Providers come to you — no sales calls' },
              { k: 'Full disclosure', v: 'Costs and credit impact shown upfront' },
            ].map((s) => (
              <div key={s.k} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <div className="font-mono text-sm text-cyan-300 mb-1.5">{s.k}</div>
                <div className="text-xs leading-5 text-zinc-500">{s.v}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          FAQ — dispute-engine focused
          ============================================================ */}
      <section className="relative py-16 px-4">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-black text-center mb-8">Frequently asked questions</h2>
          <div className="grid md:grid-cols-2 gap-3">
            {FAQS.map((faq) => (
              <details key={faq.q} className="group rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">
                <summary className="flex items-center justify-between gap-3 px-5 py-4 cursor-pointer font-semibold text-sm list-none">
                  {faq.q}
                  <span className="text-cyan-400 text-lg flex-shrink-0 transition-transform group-open:rotate-45">+</span>
                </summary>
                <div className="px-5 pb-4 text-sm text-zinc-400 leading-relaxed">
                  {faq.a}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          PORTAL LOGINS
          ============================================================ */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-400 mb-3">Team & Partner Access</p>
            <h2 className="text-3xl font-black">Log in to your portal</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PORTALS.map((portal) => (
              <div
                key={portal.title}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-6 hover:border-white/20 hover:bg-white/[0.05] transition-all flex flex-col"
              >
                <h3 className="text-base font-bold mb-2">{portal.title}</h3>
                <p className="text-sm text-zinc-500 mb-4 flex-grow">{portal.desc}</p>
                <Link
                  href={portal.href}
                  className="inline-flex items-center justify-center px-4 py-2 bg-white/10 hover:bg-white/15 border border-white/10 text-sm font-semibold rounded-lg transition-colors"
                >
                  {portal.cta} →
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          FINAL CTA
          ============================================================ */}
      <section className="relative py-24 px-4 text-center overflow-hidden">
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[700px] h-[300px] bg-violet-600/20 rounded-full blur-[100px]" />
        <div className="relative max-w-2xl mx-auto">
          <h2 className="text-4xl sm:text-5xl font-black mb-4">
            See what SI finds in <span className="bg-gradient-to-r from-cyan-300 to-fuchsia-400 bg-clip-text text-transparent">your report.</span>
          </h2>
          <p className="text-zinc-400 mb-8 text-lg">
            Import a report, get your flagged inventory in seconds, and decide what to challenge — free.
          </p>
          <Link
            href="/report-import"
            className="inline-block px-12 py-5 bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xl font-black rounded-xl shadow-2xl shadow-violet-600/40 hover:shadow-violet-500/60 hover:-translate-y-1 transition-all"
          >
            Scan My Report →
          </Link>
          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-zinc-500">
            <span>✓ Free to start</span>
            <span>✓ No credit check</span>
            <span>✓ You approve every letter</span>
            <span>✓ Delete your data anytime</span>
          </div>
          <p className="mt-4 text-sm text-zinc-500">
            Need debt relief instead?{' '}
            <Link href="/assessment" className="text-cyan-400 hover:text-cyan-300 font-medium">Take the free assessment →</Link>
          </p>
        </div>
      </section>

      {/* Compliance disclosures */}
      <section className="py-12 px-4">
        <div className="max-w-3xl mx-auto">
          <ComplianceDisclosure />
        </div>
      </section>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg className="w-4 h-4 text-cyan-400" fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
    </svg>
  );
}

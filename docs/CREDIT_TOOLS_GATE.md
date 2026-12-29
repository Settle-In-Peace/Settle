# Credit Tools Gate — the two-path entitlement (LOCKED 2026-12-29)

Status: **decisions locked by owner delegation** — "whatever you suggest, put it
in stone and implement it now." This document is the stone. Changing any
locked item requires an explicit owner directive referencing this file.

## 1. Locked decisions

| # | Decision | Locked value |
|---|---|---|
| 1 | What's gated | **Credit-powered tools only** — report import/parse, credit analysis, dispute generation, score tracking. The dashboard, assessment, and free features NEVER gate. |
| 2 | Path A | **Connect credit monitoring** (MFSN / IDIQ enrollment) — tools unlock free; we earn affiliate commission. Inline FTC 255 disclosure at the button: "We earn a commission when you enroll — it doesn't cost you extra." |
| 3 | Path B | **Tools subscription** — upload your own reports, pay monthly. |
| 4 | Path B price | **$19.99/mo founding rate, locked forever** for anyone who subscribes during the founding window. **$24.99/mo standard** after the window closes. NO time-varying price — flat subscription, same amount every month. |
| 5 | Why not $24.99-first-month | Rejected: front-loaded pricing is conversion-backwards (maximum price sensitivity at signup, before value is proven) AND is shaped like the advance-fee structure CROA/state CSO laws scrutinize. Uniform recurring SaaS billing is the clean posture. |
| 6 | Three-bureau requirement | Full analysis requires all three bureau reports (Equifax + Experian + TransUnion). Partial uploads get partial analysis with honest labeling — never blocked, never silently incomplete. Bureaus detected server-side by the extraction engine (already built). |
| 7 | Report freshness | Reports older than 30 days trigger the re-upload prompt loop: "Your reports are N days old — bureaus update weekly. Pull fresh copies free at AnnualCreditReport.com to track your progress." This loop IS the retention engine for Path B. |
| 8 | Cancellation | One-click self-serve cancel, effective at period end, no retention maze, no save-offer gauntlet. State AGs chase subscription-friction in credit-adjacent products — we are never in that story. |
| 9 | Positioning copy | DIY software tools. Never "we fix/repair/improve your credit," never score-point promises, never guaranteed outcomes. User performs their own actions. |
| 10 | Settlement-flow separation | The tools gate NEVER appears inside the debt-settlement service path — TSR sensitivity. |

## 2. Why this design (the reasoning, for future agents)

- **Gate the tools, not the dashboard.** A user walled at the door is a bounce;
  a user walled at the moment they want credit-powered features is a warm lead.
  Free dashboard users are convertible later; locked-out users are gone.
- **Both paths monetize; neither is a penalty.** Path A earns commission once;
  Path B earns recurring. The entitlement system is path-agnostic — flipping
  which path is visually preferred is a config change (`GATE_PREFERRED_PATH`),
  not a rebuild.
- **Founding-rate-forever** is a churn reducer (the locked rate is a loss to
  give up), a conversion urgency tool, and a zero-risk price experiment — once
  volume exists, new signups at $24.99 measure true elasticity.
- **3-bureau requirement is a feature, not a hoop.** Tradelines differ across
  bureaus; single-bureau analysis misses collections. The requirement is honest
  value framing AND a completeness-progress engagement mechanic. Reports are
  free weekly at AnnualCreditReport.com — the real cost is user effort, which
  is exactly why Path A (continuous monitoring data) stays attractive.

## 3. Architecture

### Entitlement resolution (server-side, single source of truth)
```
credit-tools entitlement = ACTIVE when EITHER:
  (a) credit_monitor_enrollments row status IN ('active','enrolled')  ← Path A
  (b) stripe subscription status IN ('active','trialing')             ← Path B
Exposed: GET /api/credit-tools/entitlement → { active, paths: {monitoring, subscription}, bureauCompleteness, freshestReportAge }
Enforced: CreditToolsGuard on report-import parse/confirm, analysis,
dispute-generation endpoints. JWT-only access is REJECTED with the
two-path unlock payload (never a bare 403 — the response IS the upsell).
```

### Consumer billing (NEW — billing module today is provider-side B2B)
- Stripe product "Credit Tools" on the portfolio Stripe account (same RFE
  account pattern as Dexana — owner precedent 2026-12-25).
- Prices: `price_founding` $19.99/mo (founding window open → applied),
  `price_standard` $24.99/mo. Founding rate implemented as a PRICE, not a
  coupon — "locked forever" must survive everything, including us forgetting.
- `consumer_subscriptions` table: userId, stripeCustomerId, stripeSubId,
  priceId, status, currentPeriodEnd, canceledAt. Webhook-driven
  (`customer.subscription.*`), same fulfillment discipline as farm packs.
- Founding window flag: `GATE_FOUNDING_OPEN=true` env — when flipped, new
  subs bill standard. Existing founding subs NEVER reprice (they're on the
  founding price object, not a coupon that can expire).

### Bureau completeness
- Derived from `report_imports` rows: distinct parsed bureaus per user,
  freshest report date. `complete = 3 distinct bureaus within 45 days`.
- Extraction already detects bureau (`equifax|experian|transunion|merged|unknown`);
  `merged` tri-merge reports count as all three in one upload.
- UI: three-pip completeness indicator (▮▮▯) on the tools dashboard.

### The unlock wall (web)
- Shown at first use of any gated feature: two cards side by side.
  Card A "Connect credit monitoring — tools included" (FTC 255 disclosure
  inline). Card B "Bring your own reports — $19.99/mo founding rate, locked
  forever (standard $24.99 later) · cancel anytime."
- `GATE_PREFERRED_PATH=A|B` env flips visual emphasis without rebuild.

## 4. Legal posture (legal-advisory gate applied)

- **NEEDS-COUNSEL before launch marketing:** whether conditioning credit-adjacent
  DIY tools on either payment path implicates state CSO registration in strict
  states. Mitigation in place: software-only DIY copy everywhere, no outcome
  claims. Filed in NEEDS_HUMAN.
- FTC 255 disclosure is inline at the Path A button — footer-only does not comply.
- Stripe subscription copy states recurring monthly billing, cancel-anytime,
  in plain language at the point of purchase.
- No claims of score improvement, deletion guarantees, or timeline promises
  anywhere in the gate, the tools, or marketing.

## 5. Build phases

1. **P1 — entitlement spine** (this build): consumer_subscriptions table +
   Stripe product/prices + webhook handling + entitlement resolver +
   CreditToolsGuard on report-import/analysis endpoints + entitlement endpoint.
2. **P2 — unlock wall UI**: two-path cards, completeness pips, freshness prompts.
3. **P3 — freshness loop**: staleness detection, re-upload prompts, diff-surface
   wiring (the `diff` endpoint already exists).
4. **P4 — founding-window ops**: env flip procedure, pricing-page copy, launch.

## FOUNDING WINDOW — DECIDED 2026-12-29 (owner-delegated)

The founding window stays **open** with an automatic review trigger: the
earlier of **50 active founding subscribers** or **2027-03-31**. Rationale:
zero subscribers exist at launch — closing now is meaningless; the founding
rate's job is conversion volume; 50 subs (~$1k/mo MRR) is the first point
where repricing new entrants becomes a real experiment with real revenue to
protect. The hard date prevents a forever-window. At trigger: flip
STRIPE_PRICE_DISPUTE_PRO to the standard price id
(price_1Us7IpGzFIOqs48PuuCMgOoQ) in the oracle .env + pm2 restart — no code
change, existing founding subscribers never reprice (separate price object).

# SI Dispute Engine — Product Spec (2026-12-05)

Competitive synthesis: Dispute Beast (B2C) + Credit Repair Cloud (B2B CRM), adapted to
Settle In Peace's "SI done-for-you analysis, consumer-directed execution" posture.

## LEGAL ARCHITECTURE (binding — legal-advisory skill house rules)

1. **CROA compliance by structure.** The dispute engine is a FREE software feature,
   bundled with credit monitoring or the free tier. Never a standalone paid "credit
   repair" product, never upfront fees tied to dispute services or outcomes.
   (CROA bans advance fees for credit repair services; TSR worse if telemarketed.)
2. **Consumer-directed execution.** SI analyzes and drafts; the consumer reviews every
   letter and sends it themselves (free download) or explicitly clicks mail-it per batch
   (pass-through print/postage cost only, no markup tied to outcomes).
3. **Copy rules.** NEVER "we fix/repair/boost your credit", never point-increase claims,
   never guarantees. YES: "software that analyzes your report and drafts disputes you
   review and send." Educational disclaimers on every surface. No fake testimonials,
   no invented statistics (their "220 points" reviews are their problem, not ours).
4. Letters ARE stored per user (needed for round tracking) — disclose in privacy copy;
   it's the user's own data, user-accessible and exportable.

## FEATURE MATRIX (union of both competitors, adapted)

### Phase 1 — this build
1. **Negative-item analyzer**: from imported report data (existing report-import module)
   OR manual entry, produce a disputable-items inventory: collections, charge-offs,
   late payments, public records, medical debt, hard inquiries. Per item: furnisher,
   bureau(s), balance, date, status, plus SI-selected dispute strategy + reason codes
   (inaccurate/incomplete/unverifiable/outdated/never-mine).
2. **FCRA §611 bureau dispute letter generator** (NEW — we only have FDCPA validation,
   hardship, cease-comm today): per-item, per-bureau letters (Equifax/Experian/TransUnion
   addresses embedded), citing FCRA §611, demanding verification of specific data fields,
   consumer identity block, certified-mail instructions.
3. **Letter-type ladder** for rounds: round 1 = §611 dispute; round 2 = method-of-
   verification demand (FCRA §611(a)(7)); round 3+ = escalation with CFPB complaint
   reference + intent-to-litigate framing (careful: informational, not threats).
   Plus goodwill letter (for isolated lates on otherwise-good accounts) and
   pay-for-delete negotiation letter (collections) — user picks strategy per item,
   SI recommends.
4. **Dispute tracking entities**: dispute_items (per tradeline per bureau),
   dispute_rounds (round number, sent date, response deadline = sent+30d+5mail,
   outcome: pending/verified/updated/deleted/no-response), generated letters stored.
   Deadlines surfaced on dashboard — "bureau must respond by X" is the core retention loop.
5. **/dashboard/disputes UI**: attack-style board — items grouped by status column
   (identified → letter-ready → mailed → investigating → resolved), per-item action
   (generate letter / mark mailed / record outcome), round timeline, printable packet
   (all letters for a round in one PDF-ready print view).
6. **Outcome recording + stats**: user reports result per item; aggregate "items deleted"
   counter. NO score-increase claims — but factual "X items deleted across users" is
   permissible when real (starts empty, show nothing until real).

### Phase 2 — later (stubs/hooks only in this build)
7. Mail-it integration (Lob or PostGrid — needs owner API key; print/mail/certified
   pass-through). Endpoint shape only, disabled without key.
8. Automated round reminders (Telnyx SMS + email at T+30 when no outcome recorded).
9. Score-correlation display once MFSN production is live.
10. Credit-audit lead magnet (public version of analyzer for the assessment funnel).

## REUSE MAP (already built — do not rebuild)
- `settle-api/src/relief-paths/` — letter generation patterns, content modules
- `settle-web/src/app/report-import/` — PDF import + parsing output shape
- `settle-web/src/app/dashboard/credit/` — monitoring enrollment, MFSN bridge
- Dashboard layout + DashboardBackNav, auth/token patterns, Stripe-free posture
- Debts module entities for creditor/collection account fields

## UX NORTH STAR
Dispute Beast's "Attack" metaphor without the aggression copy: user clicks
"Analyze my report" → sees itemized hit list with per-item strategy →
"Generate my dispute packet" → reviews each letter → downloads/prints or (phase 2)
one-click mail → dashboard countdowns per bureau → record outcomes → next round.

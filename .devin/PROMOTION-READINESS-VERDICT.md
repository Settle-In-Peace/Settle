# Promotion-Readiness Verdict — Settle (audit 2026-12-26)
Owner asked: promote in Facebook groups. This is the readiness verdict — the FIRST deliverable of the portfolio audit.

## VERDICT: PROMOTE — but only AFTER one 2-minute fix, and lead with the free scan, not the marketplace.

## What's TRUE and working (verified live today)
- Site 200 everywhere it matters: /, /signup, /login, /assessment, /credit-pulls
- Landing page is genuinely strong: clear SI-scan value prop, compliant language
  ("No outcome promises — ever", marketplace-not-provider framing, consent separation)
- Auth live + strict validation; registration endpoint healthy
- Dispute engine real: analyze → rounds → letter generation endpoints exist
- Lob certified mail LIVE ($12.99 first / $8.99 addl) — real letter verified in USPS pipeline
- Stripe live, webhook fixed 12-17, settlement toolkit deployed + probe-verified
- Credit-monitoring enrollment live ($29.90/mo)
- Resend key present on oracle — outbound email infra exists
- FB groundwork already done: 6 groups JOINED (40K+26K+16K+14K+7K+15K members),
  fb-monitor scanner built, value-first playbook correct: answer speed is the game

## THE CONVERSION KILLER — must fix before any promotion
**$19 priority-match fee charges consumers for a match that can NEVER complete.**
0 rows in providers WHERE status='active' AND is_accepting_leads. A paying user
hits a dead end → refund/chargeback → public complaint IN the same FB groups
we're trying to win → CROA-adjacent deception exposure. 4th surfacing in
NEEDS_HUMAN. Fix = remove STRIPE_PRICE_MATCH_FEE from oracle .env + pm2 restart
(2 min, reversible). Verdict: do it before the first post.

## The honest funnel math
- 7 registered consumers EVER, 0 assessment completions, lifetime paid count 0
- NOT because the funnel is broken (verified working) — because traffic has never existed
- Means: promotion is not premature, it's the missing input. The funnel is unproven
  only because untested — exactly what promotion fixes.

## What promotion should LEAD with (ranked by conversion logic)
1. **Free report scan** — strongest hook, zero friction, zero regulated-claims risk,
   the product demo IS the marketing. Stranger uploads report → sees their own
   tradelines decoded → hooked. This is the asset no competitor group-comment gives.
2. **Sprint-mail letters $12.99** — real deliverable, real price, instant gratification
   ("we physically mail it, certified"). Small ticket = low trust barrier.
3. NOT the marketplace/provider matching — zero supply, kill in all copy until supply exists.
4. NOT credit monitoring as lead — it's retention revenue, not acquisition.

## Compliance posture for posts (non-negotiable)
- Value-first answers to real questions, no score-increase promises, no guaranteed
  deletions, no "remove accurate items" — CROA/TSR personal liability, lawyers watch these groups
- Speed is the entire game: lawsuit threads lock in 1-2 days. Scan→draft→owner-review→post
  must be same-day. Verbatim owner review gate applies to every post.

## Blockers that are NOT promotion blockers (parallel tracks)
- Affiliate network signups (Impact/Commission Soup etc.) — monetization depth, not needed for v1 traffic
- Apple account unlock — mobile lane, independent
- Provider supply build — needed before marketplace copy, not before scan/letters promotion

## Residual unknowns worth one probe each
- Does verification email actually land in inbox (not spam)? — one real signup test
- Post-scan conversion path: scan → letter → Lob checkout — untested end-to-end with real user eyes

# Settle Partner Portal — Referral Org Visibility (SPEC DRAFT, not approved)

> Owner directive 2026-12-23: dealerships (and credit-repair partner orgs generally) refer clients
> to Settle, and want to track referral progress via a subscription account. Primary use case:
> car dealership refers a credit-denied customer; when the customer completes the program they
> come back finance-ready — the dealer's incentive to refer AND to watch.
> "Do both" noted: DaaS tenant progress views are a separate, later spec. This one is the referral-org product.
> Nothing ships without owner approval + legal-advisory sign-off.

## The business logic (why this product is strong)

Dealerships lose sales daily to bad credit. A referred consumer who completes settlement is a
returning car buyer. The dealer will PAY for visibility because it tells them when to re-engage
the customer. This is the rare referral product where the referrer's incentive perfectly matches
the consumer's interest.

## Hard legal constraints (legal-advisory gate, non-negotiable)

1. **FLAT-RATE SUBSCRIPTION ONLY.** Never per-referral, per-client, per-conversion, or revenue-share.
   Per-outcome money on credit/debt services = CROA/TSR exposure. The subscription is for software
   access, priced flat monthly, independent of how many clients the org refers or what happens to them.
2. **Consumer opt-in consent is mandatory.** The consumer's enrollment/progress is their private
   financial data. At enrollment, the consumer must affirmatively allow the referring org to view
   program status — checkbox, revocable anytime, never pre-checked, never bundled-into-other-consents.
3. **Milestone-only visibility.** Org sees PROGRAM STAGE, nothing financial:
   - visible: stage milestones (enrolled / documents complete / program active / first settlement reached / program completed / withdrawn), approximate percent-through-program
   - NEVER visible: debt amounts, creditor names, account numbers, payment amounts, credit scores (FCRA minefield — do not touch), income/PII
4. **FTC 16 CFR 255 disclosure** — the consumer must see the relationship disclosed: "X referred you" is inherent in the consent ask, and any dealer marketing of the program needs material-connection disclosure.
5. No "guaranteed results" / credit-improvement promises anywhere in the portal copy — unverifiable claims rule.

## What exists today (verified in codebase)

- `POST /orgs` self-serve org creation (API only, no web UI) — seats/org/member entities, Stripe checkout endpoints
- Affiliates module: affiliate-conversion entity, postback infra — referral attribution bones exist
- Consumer enrollment flow (settle-api consumer-enrollment controller)

## Build plan

### Phase 1 — attribution + consent spine (API)
- `partner_referrals` table: org_id, consumer_user_id, referral_code, consented_at, consent_revoked_at
- Referral links: partner.getsettleinpeace.com-style or settleinpeace.com/r/<code> landing — attributes signup to org
- Consent step in enrollment flow: "X dealership referred you. May they see your program stage? (they never see amounts, accounts, or credit data) — yes/no, changeable anytime"
- Progress API: GET /orgs/me/referrals → list of consented referrals with stage + percent only

### Phase 2 — org-facing web UI (settle-web)
- /partner/register — org creation, agreement to flat-rate subscription terms + data-use terms
- /partner/dashboard — referral list, stage badges, filter by stage, "completed recently" view (their re-engage list)
- Stripe flat-rate subscription checkout (monthly, per-org flat — NOT per-seat, NOT per-client)
- Consent revocation honored in near-real-time

### Phase 3 — polish
- Email alerts to org when a referral hits "program completed" (the car-sale trigger) — transactional email, no marketing without separate consent
- Export CSV of stages (no financial data — same rules)

## Copy rules for the portal (plain english, per owner voice rule)

- Dealer-facing pitch line draft: "you sent them to fix their credit. know when they're ready to buy."
- Consumer consent line draft: "X dealership sent you here. is it ok if they see how far along you are? they'll never see dollar amounts or account details — just your progress. you can change this anytime."

## Open owner decisions

1. Pricing: flat monthly per org — what number? ($49–199/mo is the plausible SaaS range for this; cost of a car-sale margin justifies the high end)
2. Standalone partner subdomain vs path on main site
3. Does the DaaS spec wait or run parallel after this lands

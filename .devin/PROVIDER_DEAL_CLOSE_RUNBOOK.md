# Provider Deal-Close Runbook — founding cohort replies

Written 2026-12-28 ahead of the 21-company outreach wave (fires in the 9am rotation).
Purpose: when a provider reply lands (surfaced via outreach-feedback scanner →
NEEDS_HUMAN or direct inbox), any agent can close the loop WITHOUT re-deriving this.

## The machinery (all verified live 2026-12-28)

- Replies land in settleinpeacenow@gmail.com — direct (replies to outreach) or via
  partners@settleinpeace.com → CF catch-all forward (empirically proven with a
  cross-sender probe). Scanner sweeps every 20 min.
- Self-serve enrollment: `POST /api/providers/enroll` — public, no password, creates
  `pending_review` row (throttled 5/hr). Web surface: settleinpeace.com/providers.
- Admin approval: `GET /api/admin/providers/pending` + `POST /api/admin/providers/:id/approve`
  (JwtAuthGuard + AdminGuard). On approval the provider is emailed a password-setup link.
- Provider sets password (`POST /api/providers/set-password` with the emailed token),
  logs into /portal, goes to /portal/billing — the founding checkout button is wired:
  `POST /api/stripe/provider-subscription` `{tierId: 'marketplace_seat_founding'}`.
- Stripe: founding price `price_1UevJlGzFIOqs48PS219Riit` = $99/mo, 30-day trial
  hardcoded into the checkout session (`trial_period_days: 30`), month-to-month after.
  Webhook provisions on payment. Env vars present on prod.

## Close-path when a warm reply lands

1. Reply personally (team voice — NEVER the owner's name per the 12-21 directive).
   Answer their question directly first; then point at the enrollment link.
2. Enrollment link to send: https://settleinpeace.com/providers (apply/enroll surface).
3. Watch `GET /api/admin/providers/pending` (or poll the DB row) — approve fast,
   speed-to-lead is the whole game. The approval emails them the password link
   automatically.
4. They self-serve the rest: password → /portal/billing → founding checkout.
5. If anything in the self-serve chain breaks for them, the fallback: create the
   Stripe checkout session directly via Stripe API with metadata
   `{type: 'provider_subscription', providerId, tier: 'marketplace_seat_founding', seats: '1'}`
   and `subscription_data.trial_period_days: 30` — the webhook keys off that metadata,
   so manual sessions provision identically. Never create a session without it.

## Copy compliance reminders (legal-gated)

- Flat-rate ONLY. Never quote per-lead pricing or revenue share — "lead flow details
  shared during onboarding" is the approved phrasing.
- No consumer-volume claims — consumer traffic is honestly zero-ish today; the pitch
  is ground-floor founding positioning. Do not improvise numbers.
- Do NOT promise "first pick on lead volume" or "first 5 per state" as contractual
  terms — both are TBD flags in docs/provider-founding-terms.md.
- Sign as "The Settle In Peace Team" — never the owner's name.

## What NOT to do

- Don't invent discounts beyond $99/mo locked-12mo — price changes are owner-decision.
- Don't mark a provider `active` manually in the DB to skip the approval email — the
  password token flow keys off the approval path.

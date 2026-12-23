# Attorney Directory Monetization Spec (DRAFT — owner review required before build)

Status: internal scaffolding, NOT approved for build yet.
Author: devin session 2026-12-18/19 · governing law: legal-advisory SKILL (flat-rate only), ABA/CA Rule 7.2

## Compliance frame (non-negotiable)

- Attorneys may pay ONLY flat-rate advertising + software fees. Never per-lead,
  per-contact, per-inquiry, per-client, per-revenue, or any meter that moves
  with inquiry volume. (ABA Model Rule 7.2 / CA Rule 7.2; uncertified lawyer
  referral service risk.)
- Consumer inquiries flow free and direct, always, to free and paid attorneys
  alike. No gating, no delays, no relay-number obfuscation. Paid tiers
  differentiate on VISIBILITY and ATTORNEY CONVENIENCE — never on access to
  the consumer.
- Paid placement is always labeled (Featured/Sponsored) per FTC 16 CFR 255.
- "Recommended"-shaped UX is forbidden beyond disclosed paid placement: no
  algorithmic "best match for you" steering toward paying attorneys.

## What already exists (verified 2026-12-18)

- `providers` entity: `featuredTier` (founding/featured/exclusive), `featuredRegions`,
  `featuredUntil`, `stripeCustomerId`, `stripeSubscriptionId`
- Directory ordering already tiers: exclusive → featured/founding → free
- Claim flow: `/attorneys/claim` → email link (72h) → manage profile
- Directory page + per-attorney `[slug]` pages, compliant copy already in place

## Pricing structure (proposal — owner sets final numbers)

| Tier | Price | What it includes |
|---|---|---|
| **Free** | $0 | Firm name, city/state, practice areas, phone/website, contact form (delivered direct + instant), claimable profile, edit own listing |
| **Featured** | $149/mo per metro | Top of one metro directory (above free), "Featured" badge (disclosed), enhanced profile: logo/photo, headshots, long-form bio, credentials bar admissions, video intro, inquiry inbox w/ instant notifications + read-receipts, response templates, review management (respond to reviews), analytics (profile views, inquiry counts, click-throughs — read-only measurement, NOT a billing meter) |
| **Metro Exclusive** | $499/mo per metro | Everything in Featured + sole paid placement in that metro ("Sponsored" label), featured on practice-area pages for that metro, homepage/local-page rotation inclusion. Hard cap: ONE exclusive per metro — scarcity pricing, not lead pricing |
| **Multi-office** | per-seat pricing: $149/mo base + $75/mo per additional attorney profile | Firm-level billing, per-attorney sub-profiles |
| Annual prepay | 2 months free (pay 10, get 12) | still flat — discount on time, never volume |

Pricing rationale anchors: Justia/Avvo comparable placements run $100–$800/mo
depending on metro size. Bankruptcy-only niche in secondary metros supports
the lower end; San Diego/LA/Phoenix the upper. Numbers above are the default
suggestion — owner's call.

## Metro definition & exclusivity mechanics

- Metro = canonical list (e.g. "San Diego", "Los Angeles", "Phoenix") — a
  curated metro table, not free text. Each attorney listing maps to exactly
  one primary metro (service-area states remain separate).
- `featuredRegions` (already on entity) stores metro codes per tier.
- Exclusive enforcement: transactional check at checkout completion — if an
  active exclusive exists for metro M, the exclusive SKU for M is not
  purchasable; waitlist instead (capture demand + price signal).
- `featuredUntil` governs expiry; a nightly job demotes expired tiers and
  emails a renewal nudge 7/3/1 days before expiry. Expired exclusives trigger
  waitlist notification to the next firm.

## Claim → onboarding → upgrade funnel

1. `/attorneys/claim` — email entry (exists). Token link 72h (exists).
2. Claim landing: verify bar number + state (lightweight verification — bar
   number format per state + firm-domain email match; no manual review for v1,
   flag mismatches for staff queue).
3. Portal dashboard (`/providers/...` — extend existing provider portal):
   - Profile editor (all free)
   - Inquiry inbox (free tier: inquiries listed; instant email notification
     is FREE tier too — never gate consumer access)
   - Upgrade page: tier cards, metro picker with availability map
     (featured slots per metro: unlimited; exclusive: 1), Stripe checkout
4. Stripe: one product per tier (Featured, Exclusive), metered by metro as
   subscription quantity or separate line items per metro. Flat monthly,
   no usage component. Webhook syncs `featuredTier`/`featuredRegions`/
   `featuredUntil` on payment; downgrade on cancellation at period end.
5. Post-upgrade onboarding email: profile completeness checklist — higher
   conversion for them, stickier for us.

## What consumers see (unchanged principles)

- Directory sorted: exclusive → featured → free, all labeled
- Contact form on every listing → direct delivery to attorney's email of
  record + copy in attorney inbox. No platform relay of phone numbers.
- FTC disclosure adjacent to every paid badge (already in copy).

## Anti-patterns (explicitly banned in code review)

- Any endpoint that reveals inquiry content only after payment
- Pricing keyed to inquiry count, clicks-to-contact, or conversion
- Hiding/delaying free-tier inquiry delivery
- "Matched" or "recommended for you" language tied to paying attorneys

## Build order (each independently shippable)

1. Metro table + migration, backfill mapping for existing 7+ listings
2. Stripe products/prices + checkout + webhook sync (test-mode verified)
3. Portal: inquiry inbox + notification emails (instant, all tiers)
4. Enhanced profile fields (logo, headshot, bio, video URL, bar admissions)
5. Exclusivity enforcement + waitlist
6. Analytics dashboard (read-only counts)
7. Expiry cron + renewal nudges

## Open questions for owner

1. Price points — accept $149/$499 or adjust?
2. Founding tier: legacy grandfather pricing for early adopters (e.g. $99/mo
   locked for first 10 firms)? The 'founding' tier already exists in the enum.
3. Bar-verification depth: automated format check (v1) vs manual review queue?
4. Real-counsel review before first sale: one-time consumer-advertising
   counsel pass on the purchase terms (recommended, ~1h of counsel time).

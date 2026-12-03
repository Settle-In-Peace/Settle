# Bankruptcy Attorney Program — compliance-first design (DRAFT v2026-12-03)

Status: DRAFT pending counsel review (mirrors provider-founding-terms posture — NOT live ToS).
Gate: `legal-advisory` skill, house rules 1/3/4; review verdict at bottom.

## The strategy

Consumers who land on `/relief-options` and self-identify with the bankruptcy
track are the highest-intent audience a consumer-BK attorney can reach. Settle
monetizes that position the SAME way it monetizes everything else in the
portfolio: **flat-rate directory placement** — never per-lead, never
per-referral, never fee-sharing.

## Hard legal boundaries (why it must be flat-rate)

1. **No per-referral or per-lead fees, ever.** House rule 1: regulated services
   (debt settlement = FTC TSR) flat-rate only. For attorneys specifically:
   ABA Model Rule 7.2(b) / CA Rule 7.2 — a lawyer shall not give anything of
   value for recommending the lawyer's services, with narrow exceptions for
   (a) reasonable advertising costs, (b) certified lawyer referral services.
   **Flat-rate advertising is the safe lane; per-lead pricing is the illegal lane.**
2. **California LRS certification trap.** A "lawyer referral service" that
   matches consumers to specific attorneys for profit must be certified by the
   State Bar (Bus & Prof. Code § 6155). Operating uncertified is a crime.
   Design consequence: **this is a self-select directory, not a matching
   service.** Consumers browse and choose; we never say "we matched you with"
   or route an individual to a specific attorney. The existing `/attorneys`
   directory already follows this posture — BK inherits it.
   → Even so: whether ANY paid-placement directory crosses into LRS territory
   in CA is a judgment call → **NEEDS-COUNSEL before first dollar.**
3. **Not vetted.** Every listing carries "independent, not vetted or employed
   by Settle In Peace" — no endorsement posture. We never verify outcomes.
4. **FTC 16 CFR 255** — every paid placement is labeled "Featured — paid
   placement" inline at the listing, not just in a footer.
5. **No outcome claims** — never "guaranteed discharge", never savings numbers.

## Product design

- Providers already carry `serviceTypes` including `bankruptcy` (schema exists —
  no migration needed). BK attorneys enroll through the existing provider
  enrollment + claim flow (domain-email verification already built).
- `/attorneys` directory gains a bankruptcy specialty filter (the directory
  already has type/state filters — extend, don't fork).
- **Founding placement**: flat-rate monthly featured slot, priced from the
  Stripe catalog like existing founding tiers ($75/mo founding featured —
  see docs/provider-founding-terms.md). First 10 BK attorneys get founding
  rate locked 12 months. Featured slots rotate within the filter results and
  are always labeled paid.
- Consumers self-select. Click-tracking already exists (per-target
  website/phone counters) — attorneys get the same listing-stats dashboard.

## What we never build

- Per-lead or per-signed-case pricing — illegal lane (fee-sharing).
- "We matched you" / concierge referral flows — LRS certification exposure.
- Screening/vetting language — implies endorsement we can't support.
- Any free-consult booking flow where Settle is the intermediary of record —
  the attorney's own site/phone handles intake.

## Rollout sequence

1. [x] `/relief-options` bankruptcy track links to `/attorneys` (landed with relief-paths)
2. [x] Directory already bankruptcy-scoped — `type=attorney` filters `serviceTypes LIKE '%bankruptcy%'` (verified in providers.service.ts)
3. [ ] Seed initial BK attorney listings in CA/TX/FL (unclaimed, same seed pattern as seed-attorneys-2)
4. [ ] Outreach to BK attorneys (flat-rate founding offer) — owner/counsel-gated, never auto-sent
5. [ ] NEEDS-COUNSEL sign-off on directory-vs-LRS posture before charging anyone

## Legal review verdict

**LEGAL-FIX before revenue:**
1. Per-referral/per-lead monetization prohibited outright — design complies (flat-rate only). ✔ by construction
2. CA LRS certification question for paid placement directories → NEEDS-COUNSEL before first paid placement goes live.
3. Inline paid-placement disclosure must ship WITH the first featured listing — block deployment of any featured BK slot without it.
4. "independent, not vetted" disclaimer present on every attorney listing — verify in `/attorneys` UI before outreach.

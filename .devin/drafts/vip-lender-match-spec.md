# VIP Lender Match — Product & Compliance Spec
**Status:** approved direction 2026-12-18 · pre-launch legal consult gate noted
**Scope:** BUSINESS credit cards and business loans ONLY. Never consumer-purpose credit.

## Core model

Lender match is a VIP feature connecting credit-repaired business owners to vetted
lending partners. Monetization is **lender-paid referral commissions** as the default;
borrower-paid success fees only as a disclosed fallback (cap 1-3%) where a lender
won't pay partners. **Never** undisclosed borrower fees; never advance fees of any kind.

## Gating: VIP = membership + eligibility (both required)

1. **Membership tier** — new `vip` tier flag on users. Initially hand-granted by admin
   (owner picks members); pricing/paid tier decided later, decoupled from this build.
2. **Eligibility unlock** — lender match UI unlocks only when eligibility criteria met:
   - credit score recovered to configurable threshold (default 640) per monitoring data
   - business profile completed and verified-genuine (see intake)
   Rationale: (a) retention engine — visible prize at the end of the credit-repair journey;
   (b) protects lender relationships — we only send fundable applicants;
   (c) compliance — no implication of guaranteed approval.

## User flow

1. `/dashboard/funding` — gated route. Non-VIP → teaser/explainer (no approval promises,
   copy rules below). VIP-but-ineligible → progress toward unlock (score bar). VIP+eligible
   → business intake.
2. **Business intake** (the anti-look-through defense + match input):
   - legal business name, EIN, entity type, state
   - time in business (months), monthly revenue range, industry (dropdown)
   - business bank account yes/no, business address vs residential
   - funding amount sought, use of funds (must be business purpose, attest checkbox)
   - existing business credit lines
   Recorded attestation: "funds are for business purposes only" with timestamp.
3. **Match results** — matched lenders from vetted catalog with honest fit notes.
   No "pre-approved" language ever: "matched", "fits your profile", approval always
   the lender's decision.
4. **Application handoff** — tracked link/intro per user per lender (unique referral
   code or link). Click + application events logged.
5. **Outcome tracking** — status pipeline: matched → applied → approved/funded/declined.
   Initially manual admin update from lender reports; later webhook/email parsing per lender.
6. **Written compensation disclosure** shown before every application handoff and
   archived per user: who pays us, roughly how, that it doesn't change their terms.
   (FL/CA/NY/GA/UT/VA commercial financing disclosure alignment.)

## Lender catalog (admin-curated)

- `/admin/funding` — manage vetted lenders: name, products (cards/LOC/term/SBA-adjacent),
  min criteria (score, time-in-biz, revenue), compensation model (lender-paid % / flat /
  fallback success-fee), referral mechanics (link pattern / rep contact), vetting notes,
  active/inactive.
- Match logic v1: deterministic criteria filter + rank — no ML needed.
- Seed with Track A affiliate programs (Nav, Capital on Tap slots exist in card_offers)
  once approvals arrive; direct bank relationships added as signed.

## Compliance copy rules (hard rules, enforced in review)

- NEVER: guaranteed approval, pre-approved, "you will qualify", advance-fee framing,
  "pay to access lenders"
- ALWAYS: "approval is the lender's decision", compensation disclosure before handoff,
  business-purpose attestation in intake
- VIP marketing copy sells standalone membership value (priority support, enhanced
  monitoring, the funding-access feature) — never implies payment purchases approval
- TSR-awareness: no telemarketing script promises loans; dialer scripts for partners
  must not offer consumer loan assistance

## Pre-launch gates (owner)

- [ ] 1-hour consult with lending/broker-compliance attorney (FL commercial financing
      disclosure + CSO look-through exposure) before first funded deal
- [ ] Written lender agreements signed before activating each direct lender
- [ ] Mailing-address decision (CAN-SPAM) — disclosure emails ride these rails too

## Build phases

**Phase 1 (this build):** vip tier flag + admin grant UI; `/dashboard/funding` gated shell
with eligibility logic; business intake form + attestations; lender catalog schema +
admin CRUD; deterministic match; tracked handoff links; outcome pipeline + admin updates;
disclosure archiving. No monetization claims anywhere until agreements signed — catalog
can run empty/seeded-with-pending state.
**Phase 2 (later):** paid membership billing, lender webhooks/report ingestion, score
auto-unlock tuning, performance analytics per lender.

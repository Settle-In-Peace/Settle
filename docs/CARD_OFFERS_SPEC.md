# Card Offers Module — spec (draft v1, 2026-12-28)

## What this is

The monetization surface referenced in the Bankrate publisher application:
credit card offers matched to the user's rebuild stage, shown in-app and on
the web. Network-agnostic — offers come from a JSON-driven catalog so any
affiliate network's links (Bankrate primary, Awin fallback) drop in without
code changes.

## Why now

Bankrate application submitted 2026-12-27. While review runs (days), the
placement machinery gets built so approval → revenue is a config change,
not a code project.

## Legal frame (legal-advisory review, 2026-12-28) — NON-NEGOTIABLE

Verdict: LEGAL-OK with conditions. This model is standard industry practice
(Credit Karma / NerdWallet shape) but the conditions below are hard gates:

1. **FTC 16 CFR 255 — inline disclosure at every placement.** "We may earn a
   commission when you apply through these links" — adjacent to the offers,
   readable without expanding anything. Footer-only disclosure is a violation.
2. **No freelanced card terms.** APR, fees, rewards, approval odds copy comes
   ONLY from network-provided compliant creative/data feeds. Never invent or
   paraphrase terms — issuers' compliance teams audit this, and Bankrate
   explicitly reviews publisher marketing. "Guaranteed approval" style claims
   are banned absolutely.
3. **No steering by payout.** Offer ordering is by suitability for the
   rebuild stage (reports to all 3 bureaus, fee level, approval likelihood
   for thin/damaged files) — never by commission size. If a placement is
   ever commercially influenced, that influence is disclosed.
4. **Money-flow separation (CROA hygiene).** Card affiliate revenue is a
   distinct revenue line from anything credit-repair-related, recorded in
   the project ledger as its own category. Settle's posture stays
   education/self-service — cards are a separate product category we
   recommend, not a credit repair service.
5. **Privacy/terms sync.** When affiliate tracking links/pixels go live,
   privacy policy must disclose them (they're third-party trackers).
   Terms get an affiliate-disclosure section pointing at the same facts.
6. **House-rule note (flagged, not blocking):** portfolio rule says flat-rate
   only, never per-referral on regulated services. Analysis: card offers are
   NOT a regulated settlement/repair service — they're a separate consumer
   product category, and per-action affiliate commissions are the industry-
   standard monetization for exactly this surface. Proceeding on that basis;
   owner can override.

## Product design

### Rebuild-stage matching (the differentiator)

The user's rebuild stage drives which offers surface:

| stage | signal | offer set |
|---|---|---|
| starting | no positive history / thin file | secured cards, credit-builder cards |
| mid-rebuild | disputes in flight, utilization dropping | secured + entry unsecured (credit-builder lines) |
| graduating | clean reports landing, scores recovering | unsecured no-annual-fee, first rewards cards |

Stage inference v1: simple rules over data we already have (dispute rounds,
utilization entries). No score promises anywhere in copy — we describe the
card, not the outcome.

### Surfaces

1. **In-app "Next step" card** — dashboard placement: after a user completes
   a dispute action or utilization milestone, the contextual offer surfaces
   as the natural next step. One card at a time, dismissible, never blocking.
2. **Web content integrations** — educational articles (The Credit Playbook
   series) carry relevant offers inline, each with the disclosure adjacent.
3. **Offers catalog page** — `/cards` browse surface, all stages visible,
   disclosure at top AND per-card.

### Data shape (network-agnostic)

```json
{
  "offer_id": "bankrate-<slug>",
  "network": "bankrate|awin|direct",
  "name": "as issued",
  "issuer": "...",
  "stages": ["starting", "mid-rebuild"],
  "terms_html": "<network-provided compliant creative>",
  "apply_url": "<tracking link>",
  "active": true,
  "compliance_reviewed_at": "date an agent verified terms match network source"
}
```

Offers live in a versioned JSON file (v1) or DB table (v2 when feeds arrive).
Nothing renders unless `compliance_reviewed_at` exists — structural
enforcement of rule 2.

## Build phases

- **P0 (this spec)** — legal frame + design. Done here.
- **P1 (awaiting approval)** — module scaffold: catalog loader, stage
  inference, `/cards` page + disclosure components, in-app card surface.
  Ships with zero live offers (empty catalog) so nothing external-facing
  changes until the owner approves placement AND the network approves us.
- **P2 (on Bankrate approval)** — drop in their creative/links, verify each
  offer's terms against network source (compliance_reviewed_at), owner
  approves placements verbatim, go live.
- **P3** — conversion tracking (server-side postbacks if network supports),
  performance loop into which stages convert.

## Owner decision points

1. Approve P1 build (internal scaffolding, nothing user-visible yet).
2. Placement positions in-app — the dashboard "next step" card is a product
   decision; alternatives: dedicated tab, settings-adjacent, post-action only.
3. Whether cards monetization is Settle-internal revenue or flows through
   Notyced marketing structure (intercompany question — HQ accounting).

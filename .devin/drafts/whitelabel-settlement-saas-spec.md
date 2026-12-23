# WHITE-LABEL SETTLEMENT TOOLKIT — B2B SaaS spec v1 (DRAFT 2026-12-18 — internal, owner review)
# The play: sell the weapons, not the fight. Licensed settlement companies carry the regulatory burden; we sell them software flat-rate.

## The pitch in one line
"Your negotiators spend 70% of their time on letters, mail tracking, and pipeline spreadsheets. We built the engine that automates it — flat monthly rate, your branding, your license, your clients."

## Target customer
- Small-to-mid licensed debt settlement firms (5-50 negotiators)
- They already hold state licenses/bonds — that's exactly why THEY are the customer and we never touch settlement
- Secondary: credit repair organizations (same tooling, adjacent vertical — but note CROA-adjacent copy must stay careful)

## What they get (all exists TODAY in production — this is packaging, not building)

| Component | Already built | White-label delta |
|---|---|---|
| Letter engine (dispute + settlement + specialty bureau) | ✅ live | template branding per-org |
| Sprint Mail rails (print/certified/track per letter) | ✅ live | per-org billing aggregation |
| Consumer pipeline dashboard (imports, tradelines, flags) | ✅ live | org-scoped multi-client view |
| Dialer (Telnyx/ViciDial, campaigns, skip trace) | ✅ live | per-org numbers + seat management |
| Milestone/alert system | ✅ live | negotiator-assignment routing |
| Doc/esign acknowledgment gates | ✅ live | org-specific compliance text |

The honest build cost is mostly: multi-tenant org-scoping of existing tables, org admin console, branding config, per-org usage billing aggregation. The hard IP (letters, mail, pipeline) is done.

## Pricing hypothesis (flat-rate — legal-advisory house rule, no per-outcome fees ever)
- Platform fee: $499/mo base up to 10 negotiator seats, $49/seat beyond
- Sprint Mail passthrough at cost + $1/letter margin
- No per-client, per-settlement, or %-of-settlement fees — EVER (TSR contamination risk)

## Revenue math
- 5 firms × avg $800/mo blended = $4k/mo — equals 20 direct SaaS dealerships
- Sales cycle: weeks not months — demo IS the product (show them their own letter flow)
- Churn-resistant: once a firm's client pipeline lives in the system, leaving means re-papering hundreds of active settlements

## Compliance moat (why this is the right structure)
- We never touch consumer funds, never negotiate, never see outcome-contingent revenue
- Customer = the licensed firm. They comply with TSR/state law; we sell software under ordinary commercial terms
- Contract must include: firm warrants licensing, indemnification, no-agency clause, software-not-services framing

## Sales motion
1. Build org-scoped multi-tenancy (the real engineering work)
2. Demo tenant seeded with synthetic clients — the pitch is a live walkthrough
3. Target list: state-licensed settlement firm registries are PUBLIC — licensed-firm lists per state are literally published by regulators. Free lead list.
4. Outbound: dialer + email, same machinery as dealer recruitment

## Open questions for owner
1. Brand: white-label under SI/"powered by" or fully invisible?
2. Do we require firms to use our Sprint Mail rails (margin) or allow self-mail?
3. Pricing comfort at $499 base — or land-grab at $299 for first 10 firms?

# DaaS Tenant Portal Spec — org-scoped client visibility for seat renters

**Status:** draft for owner review — internal scaffolding, nothing builds without approval
**Date:** 2026-12-23
**Companion spec:** `partner-portal-spec.md` (referral-partner side — BUILT and deployed 2026-12-23)

## The use case

A collection agency (or law firm) rents agent seats on the platform — the DaaS
product. Their agents work consumer accounts inside the system. The agency owner
needs to see their organization's book of business: every client their team is
working, settlement progress, payment status, pipeline health — across all seats,
not just the records one agent personally created.

## Audit — what exists today (verified in code)

| Piece | Status |
|---|---|
| Org registration + roles | ✅ exists — `POST /orgs`, owner/admin/agent member roles |
| Seat plans + checkout | ✅ exists — starter/pro/enterprise tiers, `orgs/me/seat-checkout`, Stripe billing portal |
| Seat usage tracking | ✅ exists — `seats/usage` endpoint, release flow |
| CRM leads/deals pipeline | ✅ exists — group_id tenant-scoped per CRM schema |
| Client progress API | ✅ exists — overview/settlements/payments/milestones/documents per client |
| Agent dialer + numbers | ✅ exists — org-scoped already |
| Web DaaS landing page | ✅ exists — `/daas` (marketing surface) |

## The critical gap — verified in code

**`ClientPortalController.assertClientAccess` is single-owner only:**
`client.userId !== user.sub → 403`. Translated: an agency agent can only see
client records they personally own. The org owner cannot see anything their
agents' clients are doing. The entire tenant-visibility premise — the thing a
collection agency is actually paying rent for — does not exist.

Secondary gaps:

1. **No org workspace UI** — `/daas` is a marketing page. There is no authenticated
   org dashboard where an owner sees the org's book of business.
2. **No org-level rollup API** — no endpoint answering "how is my org doing":
   total clients, active settlements, payments this month, milestone velocity.
3. **Client→org linkage unclear** — clients attach to users, not obviously to orgs.
   The tenancy spine (which org's book does this client belong to?) needs to be
   explicit, not inferred per-query.

## Legal/compliance frame (per legal-advisory gate)

Different posture from the partner portal — this is B2B2C where the org is a
*regulated actor themselves* (collection agencies are licensed under FDCPA/state
law). Key positions:

1. **The agency, not us, owns the consumer relationship** — we are software
   infrastructure. The consumer's data visibility inside an org is the agency's
   compliance problem, but our architecture makes their compliance possible or
   impossible, so it must be correct: role-scoped access, audit trails, no
   cross-org leakage ever.
2. **Seat pricing is flat per-seat SaaS** — never contingent on amounts collected
   or settlement outcomes. Same CROA/TSR invariant as the partner side: we sell
   software, outcomes are theirs.
3. **Cross-tenant isolation is the existential invariant** — one leak of org A's
   debtor data to org B is a business-ending event and a regulatory one. Every
   query in the tenant path must be org-scoped by construction (query-builder
   level), not by remembered WHERE clauses.
4. **RLS exists in the schema for compliance tables** — extend that pattern to
   tenant-scoped client visibility rather than inventing a second enforcement layer.

## Proposed build — phases

### Phase 1 — tenancy spine (the unblock)
- Explicit `org_id` on client records (nullable migration; backfill where
  inferable from seat ownership, flag ambiguous for review)
- Extend `assertClientAccess`: allow if caller is a member of the client's org
  with role owner/admin (agents see only assigned clients — seat-assignment
  scoping), preserving exact current behavior for consumer self-access
- Org-scoping at the query-builder level in WorkflowPortalService

### Phase 2 — org rollup API
- `GET /orgs/me/book` — the org's clients with stage, last milestone, payment
  status (org-scoped, role-gated)
- `GET /orgs/me/rollup` — counts: total clients, active settlements, payments
  MTD, milestone velocity, per-agent breakdown for owners

### Phase 3 — org workspace UI
- `/daas/workspace` — authenticated org dashboard: book-of-business table,
  rollup cards, per-client drill-down reusing existing portal components
- Member management surface for the existing members endpoints

### Phase 4 — onboarding path
- Self-serve org signup → seat checkout → workspace (the flow exists in pieces;
  this wires it end-to-end including empty-state guidance for first client import)

## Open owner decisions

1. **Agent visibility scope** — do agents see all org clients or only their
   assigned book? Industry standard is assigned-only for agents, everything for
   owner/admin. Recommended: exactly that.
2. **Seat pricing** — plans exist in the seat-plan entity; whether those prices
   are final is an owner call (same escalation rule as the partner price).
3. **Client import** — agencies arrive with existing books (CSV/CRM export).
   In scope for v1 or manual-service onboarding for early tenants?

## Explicitly out of scope

- Consumer-facing changes — the consumer portal stays exactly as-is
- Referral-partner system — separate product, already live
- White-label/branding customization — later revenue lever, not v1

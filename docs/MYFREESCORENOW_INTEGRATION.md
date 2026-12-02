# MyFreeScoreNow affiliate integration — owner-approved for Settle in Peace (2026-12-01)

Owner directive: "continue with SIP we have api access now." Affiliate account exists (company id 33656, 1 API user configured). Docs: api.myfreescorenow.com — POST /api/auth/login {email,password} → bearer token for all protected endpoints. API products: Credit Snapshot enrollment, Funding Snapshot, 3B Reports.

## Why Settle in Peace first
Settlement clients are exactly the credit-rebuilding audience — natural funnel fit, highest-intent placement.

## Build spec
1. Vault the API credentials (owner to provide or pull from affiliate dashboard — NEVER commit).
2. Backend: thin service — token auth (cache token, refresh on expiry), enrollment handoff, conversion status polling. Plain fetch, no new deps.
3. Surface: credit-check offer inside the SIP client journey (post-settlement credit rebuilding step) + standalone landing for organic traffic.
4. LEGAL GATE (mandatory — legal-advisory skill): FCRA-adjacent. We are a REFERRER to their service, never a credit-data provider: no credit advice claims, no score guarantees, affiliate relationship disclosed per FTC 255. Copy reviewed before ship.
5. Revenue: commission per enrolled member — wire conversion tracking so revenue-standup can count it.

## Open owner items
- API username/password for the sandbox+prod API user (vault as `myfreescorenow-api`)

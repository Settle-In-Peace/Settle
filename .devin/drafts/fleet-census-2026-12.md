# Fleet Census — Traffic & Registration Across the Portfolio
**Date:** 2026-12-18/19 · **Type:** read-only analysis · **Author:** devin-fleet-census
**Question:** are the sites getting visitors at all, and where do funnels leak?

**Short answer: the funnels don't leak — they're empty. Every property is bottlenecked on TRAFFIC (nobody arrives), with the partial exception of measurement itself: we cannot even see the traffic because no Cloudflare token in the fleet has Analytics:Read.**

---

## PART A — Cloudflare traffic analytics (28 days)

### Zone inventory (all zones confirmed ACTIVE on Cloudflare)

| Property | Zone | CF Account | Zone status | Analytics data |
|---|---|---|---|---|
| settleinpeace.com | settleinpeace.com | Settleinpeacenow@gmail.com | active | **BLOCKED — token lacks Analytics:Read** |
| myfavestate.com | **zone does not exist** — actual zone is `favestate.com` | Myfavestate@gmail.com | active | BLOCKED — same |
| primetransit | primetransit.com | Rideprimetransit@gmail.com | active | BLOCKED — same |
| bargainhuntrs.com | bargainhuntrs.com | Bargain4huntrs@gmail.com | active | BLOCKED — same |
| notyced.com | notyced.com (+ legacy curbdoctors.net) | Getnotyced@gmail.com | active | BLOCKED — same |
| clipstakes.com | clipstakes.com | Clippedstakes@gmail.com | active | BLOCKED — same |
| dexanaswap.com | dexanaswap.com (+ legacy dexana.exchange) | Dexanaexchange@gmail.com | active | BLOCKED — same |

### The measurement finding (important)

Every Cloudflare API token in the fleet — the per-repo deploy tokens in `.env.cloudflare`/`.env.local` (8 repos checked) **and** the vaulted tokens (`cloudflare-prime`, `cloudflare-settle`, `cloudflare-senturyx-tunnel`) — is scoped to Workers/DNS editing only. The GraphQL analytics API rejects every one of them with:

> `Actor 'com.cloudflare.api.token.…' does not have permission 'com.cloudflare.api.account.zone.analytics.read'`

This corroborates the 2026-12-18 devin-affiliate-metrics finding ("CF deploy token lacks Analytics:Read, no GA credential vaulted") — and generalizes it: **it is true for all 7 properties, not just Settle.** There is no Google Analytics / Plausible / any third-party beacon credential in the vault either. **The owner is flying blind on traffic across the entire portfolio.** The only remaining measurement paths are (a) owner manually reads the CF dashboard per account (7 logins, 1 minute each), or (b) mint one token per account with Zone Analytics:Read and vault it — trivially cheap, see fixes below.

Note: `myfavestate.com` is not a zone in any reachable account — the live zone is `favestate.com` (per Favestate AGENTS.md: worker serves favestate.com + www). If myfavestate.com is supposed to redirect or serve, it is currently not on Cloudflare at all.

---

## PART B — Registration census (production databases, read-only)

Method: read-only `psql` SELECTs against each repo's documented DATABASE_URL (local `.env` files point at the same external prod Postgres the oracle deployments use; Notyced's URL read from its documented oracle env path). Raw row counts are inflated everywhere by agent probe/test accounts — the "genuine" columns exclude obvious probe patterns (example.com/.invalid/mailinator/test/probe/devin/disposable domains/internal domains/deleted accounts). **The genuine numbers are upper bounds** — some owner-created manual test accounts with gmail addresses may survive the filter.

| Property | DB rows (total) | Probe/test rows | Genuine users (upper bound) | Genuine signups 28d | Genuine signups 7d |
|---|---|---|---|---|---|
| Settle (settleinpeace.com) | 55 | ~48–51 | **4–7** (manual audit 2026-12-18 said 7; stricter filter says 4) | ~3 | ~2 |
| Bargain (bargainhuntrs.com) | 37 | 22 | ~15 | **0** | **0** |
| ClipStakes (clipstakes.com) | 20 | 18 | ~2 | 2 | 2 |
| Prime (primetransit.com) | 89 | 64 | ~25 (incl. some possibly-imported) | ~2 | ~1 |
| Favestate (favestate.com) | 37 | 21 | ~16 | ~6 | ~3 |
| Dexana (dexanaswap.com) | 30 | 27 | ~3 (several already deleted) | ~1 | ~1 |
| Notyced (notyced.com) | 1,423 | 17 | **~1,406 — but see below** | 1 | 1 |

### The Notyced anomaly — the 1,400 "users" are not signups

Notyced's user table looks like the portfolio's one success story until you look at the timing and domain distribution:

- **1,403 of 1,423 rows were created in April 2026** (effectively a single batch event), then: July ×1, October ×4, November ×13, December ×2.
- The April batch distributes almost perfectly evenly across 8 consumer mail providers: hotmail 196, outlook 187, mail.com 184, aol 178, yahoo 176, gmail 162, icloud 161, protonmail 157. Real organic consumer signups are 60–80% gmail; a flat 8-way split across aol.com and protonmail.com in equal measure is the fingerprint of a **purchased/seeded list import**, not registrations.

Verdict: Notyced's real organic registration count is approximately **20 accounts total**, and its recent organic rate (~1–13/month) is the same order of magnitude as every other property. The 1.4k rows should never be cited as traction.

### Cross-portfolio honest totals

Summing upper-bound genuine accounts fleet-wide: **roughly 60–65 real consumer accounts ever**, of which **~15 signed up in the last 28 days** across all seven properties combined. By contrast, the same databases hold ~600+ B2B prospect `leads` rows (carrier/dealer/realtor outreach waves) — the portfolio's databases are full of people we want to sell to and nearly empty of people using the products.

---

## PART C — Verdicts per property

**settleinpeace.com — TRAFFIC bottleneck.** The funnel machinery is the most built-out in the fleet (instant-access registration, behavioral trigger emails live-verified sending, 19 /learn articles, affiliate surfaces) and per-user engagement among the handful of real users is genuinely strong (22 report imports, 150 debts, 23 dispute letters across ~7 consumers). Conversion is unmeasurable but the binding constraint is upstream: ~3 organic signups in 28 days means near-zero arrivals. The 1 behavioral stall-nudge that fired this week went to essentially the only real eligible user in the database.

**bargainhuntrs.com — TRAFFIC bottleneck, worst in fleet.** Zero genuine signups in 28 days — not one. ~15 genuine accounts ever, all stale. Either the site gets literally no visitors or the registration path is broken; with measurement blind we cannot distinguish, but zero-over-zero for a month on a live site usually means both small traffic and no pull. Needs a smoke-test of the registration flow plus any traffic at all.

**clipstakes.com — TRAFFIC bottleneck with a pulse.** Only ~2 genuine users ever, but both arrived in the last 7 days — the fleet's best recent-per-total ratio. Worth identifying where those two came from (the social automation via Buffer is most likely) because whatever produced them is the only working acquisition channel in the portfolio.

**primetransit.com — TRAFFIC bottleneck; count inflated.** ~25 genuine-looking accounts ever but only ~2 in 28d despite the most active social/promo automation in the fleet (Buffer channels, cron jobs). The automation is posting; nobody is clicking through and registering. Activation of driver supply is irrelevant while demand-side traffic is zero.

**favestate.com — TRAFFIC bottleneck, relatively least-bad.** ~6 genuine signups in 28d / 3 in 7d is the fleet's highest recent organic inflow — still tiny, but non-zero and worth a source investigation (likely direct/search for permit-related queries, a genuinely searchable niche). This is the closest thing to a working organic funnel; doubling down here has the best expected return.

**dexanaswap.com — TRAFFIC bottleneck, near-zero everything.** ~3 non-probe accounts ever (several since deleted), ~1 signup in 28d. Crypto DEX with no visitors and no community funnel; cold-DM promo channels are scams per owner ruling. This property is pre-traffic entirely.

**notyced.com — TRAFFIC bottleneck masquerading as traction.** Real organic base ~20 accounts, ~1 signup in 28d. The 1,400-row imported list either gets activated via a compliant email/warmup campaign or it is dead weight — but note importing a purchased list into the users table also corrupts every future funnel metric for this property; those rows should be quarantined into a leads/prospects table, not counted as users.

## Ranked: 3 highest-leverage fixes

1. **Restore measurement fleet-wide (hours of work, unblocks everything).** Mint one Cloudflare API token per account (7 accounts) with `Zone → Analytics → Read`, vault them, and re-run this census with real visitor data — or cheaper: owner spends 10 minutes reading the 7 CF dashboards. Until this happens every acquisition dollar/post is unmeasurable, and we cannot even confirm whether "zero signups" means "zero visitors" or "broken signup." Every other fix depends on this one.
2. **Find and amplify the two channels that are already producing signups.** Favestate (~6 genuine/28d) and ClipStakes (2 genuine/7d) are the only properties with a pulse. Trace the source of those ~8 signups (ask the DB: referral columns, UTM capture, signup timestamps vs. social-post timestamps) and put 80% of acquisition effort into whatever that is, applied to Settle — the property with the best funnel machinery waiting for traffic.
3. **Quarantine Notyced's imported 1,400-row list out of `users` and either activate or discard it honestly.** If those contacts are ever emailed, it should be as a leads/prospects campaign with CAN-SPAM hygiene, not as fake users inflating the one dashboard metric that looks healthy. Simultaneously: smoke-test bargainhuntrs.com registration end-to-end — zero genuine signups ever in its existence is a red flag for a broken flow, not just missing traffic.

---

### Appendix — methods & limitations

- CF zone lists via `GET /client/v4/zones` per repo token; analytics attempted via GraphQL `httpRequests1dGroups` (date_geq 2026-11-20, date_leq 2026-12-17). Uniformly permission-denied; zero traffic numbers in this report are estimates by necessity, not CF data.
- DB counts are point-in-time `SELECT count(*)` against prod Postgres; probe-filtering is heuristic regex-based and both over- and under-inclusive. Settle's discrepancy (4 vs 7) comes from deleted-account emails being excluded by the filter but counted as once-genuine in the manual audit.
- No production system was modified; no writes of any kind were issued against any database or API.

## CORRECTION — 2026-12-19: traffic blindness was wrong; conversion is the sharper problem
The census claimed no credential had CF Analytics access — FALSE. Deploy tokens in repo .env.cloudflare files DO read workersInvocationsAdaptive via GraphQL with explicit accountTag filter (unfiltered viewer query fails with authz — that's the trap that produced the wrong conclusion). Real 7-day worker requests: Notyced 86.6K, Bargain 71.1K, Favestate 68.2K, Settle 44.6K. Prime/ClipStakes tokens are deploy-scoped only (need analytics permission added — owner or token edit).
CAVEATS: worker requests ≠ humans (static assets fan out, bots/crawlers inflate, Notyced spike partially = Googlebot eating the new 6.5K-url sitemap). BUT even heavily discounted, real human traffic exists fleet-wide — against ~15 signups/28d. REVISED DIAGNOSIS: distribution is not the only problem — conversion of existing traffic is near-zero. Suspect content-product mismatch: programmatic SEO pages satisfy the query without routing visitors toward product signup. NEXT AUDIT LAYER: do high-traffic SEO pages carry effective CTAs/product embeds?

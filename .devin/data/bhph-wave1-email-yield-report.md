# BHPH Wave 1 Email Harvest Yield Report

Date: 2026-12-18
Input: `.devin/data/bhph-wave1-final.csv` (150 dealers)
Output: `.devin/data/bhph-wave1-emails.csv`

## Headline yield

**76 of 150 dealers (50.7%) yielded a usable, genuinely published email address.**

Those 76 dealer rows contain **75 unique primary email addresses**: Cars & Credit of Jacksonville and Select Car & Truck Store publish the same shared contact inbox, and their site copy identifies the two operations as the same dealership group.

The outreach CSV intentionally contains one best-ranked primary address per dealer. The crawler observed **110 unique published addresses including alternates**; the 36 non-primary alternates are preserved in `.devin/data/bhph-wave1-email-harvest-report.json` rather than duplicated into the CRM-shaped CSV.

No emails were pattern-guessed. Every output address was either:

- found as an exact literal in fetched public HTML/meta/page content (**72 primaries**), or
- decoded from the site's own standard Cloudflare `data-cfemail` publication mechanism (**4 primaries**).

## Outcome breakdown

| Outcome | Dealers |
|---|---:|
| Published email found | 76 |
| Site reachable/scanned but no published email found | 48 |
| Site fetch failed/blocked/dead | 22 |
| Skipped because robots.txt disallowed crawling | 2 |
| No website in wave-1 data | 2 |
| **Total** | **150** |

Fetch-failure detail for the 22 unreachable/unscanned sites:

- 17 returned HTTP 403/bot-blocked responses
- 3 had unresolvable DNS/dead hostnames
- 1 returned HTTP 404
- 1 closed the connection without a response

The two robots-disallowed rows were Facebook URLs, not direct dealer-controlled websites. No attempt was made to bypass robots.txt or bot blocks.

## Evidence and type profile

Primary-address evidence methods:

- `mailto:` links: 36
- exact page/meta/embedded public HTML text: 36
- Cloudflare `data-cfemail` decode: 4

Email type labels after heuristic classification plus manual review of ambiguous primaries:

- role/business inboxes: 63
- personal staff/owner inboxes published on the business site: 13

Most addresses were found on contact/about/staff/finance/location pages; a smaller number appeared in the homepage footer or contact metadata.

## Production CRM update

Production `leads` rows were joined by exact E.164 phone number and updated with the primary harvested email. The SQL was UPDATE-only and included a guard to avoid overwriting nonempty email values.

Verification after execution:

- expected harvested phones: 76
- matching production lead rows: 76
- exact phone+email matches after update: 76
- production wave-1 rows with nonempty email: **76 of 150**
- production wave-1 rows still without email: **74 of 150**
- inserts performed: **0**

SQL audit file: `.devin/data/bhph-wave1-email-updates.sql`
Raw psql output: `.devin/data/bhph-wave1-email-update-psql.log`
Machine diagnostics/provenance: `.devin/data/bhph-wave1-email-harvest-report.json`

## Interpretation

A 50.7% dealer-level yield is meaningful but not sufficient to make email the primary first-touch channel for this wave. Nearly half the segment remains phone-first because sites are dead/blocked, strictly form-only, robots-disallowed, or absent. Recommended motion: use email as a parallel or follow-up channel for the 76 enriched dealers, while keeping phone as the primary channel for the remaining 74.

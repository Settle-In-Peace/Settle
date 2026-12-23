# Realtor wave-1 honest coverage report

Generated 2026-12-18. Final rows: **150**. Emails: **150**; phones: **150**. Unique emails: **150**; unique phones: **150**.

## What worked

1. **Small/independent brokerage public rosters worked best.** They publish agent names, roles, direct emails, phones, and often license numbers in one place. Examples used: AROD Partners, Mihara & Associates, JT Realty, CrossView, Mod Realty, Pax, McKinnon, Proper, Red Barn, Rivoli, Exclusive Buyer’s Realty.
2. **Buyer-focused roster pages worked especially well in Savannah.** Exclusive Buyer’s Realty is a buyer-only brokerage and its individual profile pages publish direct phone numbers; Heather Murphy Group publicly labels buyer specialists.
3. **Cloudflare email-protection did not block collection.** Where the site itself used the standard `data-cfemail` / `email-protection#` public encoding, the collector decoded the site-published contact link. This is not guessing; the encoded value is present in the public HTML and intended for visitors.

## State-registry investigation (authoritative, but not email-first)

- **Florida DBPR**: public weekly licensee CSVs are available and authoritative for license status/name/address/employer, but the documented layout does not include agent email or phone. Useful for validation, not for email-first outreach. Live search is not practical as a 150-row contact source.
- **Texas TREC / Texas open-data portal**: public daily broker/sales-agent dataset is authoritative for license status and sponsor relationships, but does not publish agent emails/phones in the available columns. Useful for validation, not contact collection.
- **Georgia GREC**: the statewide licensee database is a paid monthly extract (published order form: $200). Public lookup can verify individual licenses but is not a bulk public email source; no purchase was made.
- Consequently the wave uses public roster/profile contact data as the contact source and preserves roster-published license numbers when present (28 rows). Rows are not represented as registry-verified.

## Sources that hit walls / were not used

- `realtor.com` returned HTTP 429 during a low-volume probe; not used.
- Zillow professional pages returned HTTP 403; not used.
- Orlando NAREB directory exposed an “E-mail” link but not reliably machine-readable addresses in the public HTML; not used because the no-fabrication rule controlled.
- Future Home Realty’s very large table was technically collectable, but the wave favored smaller boutique Tampa brokerages (Mihara + JT Realty) after review.

## Coverage by state/metro

- FL / jacksonville: 16
- FL / orlando: 17
- FL / tampa: 17
- GA / atlanta: 25
- GA / macon: 15
- GA / savannah: 10
- TX / dallas: 14
- TX / houston: 18
- TX / san-antonio: 18

## Email evidence quality

- cf-obfuscated-published: 31
- mailto-published: 112
- visible-published: 7

All 150 rows have `verified-published-email` quality, meaning the exact email was copied from the cited public roster/profile. This label does **not** mean inbox placement or deliverability was tested; no messages were sent.

## Brokerage mix (honest independence caveat)

- Red Barn Realty: 25
- Mod Realty: 18
- AROD Partners Realty: 17
- CrossView Realty: 16
- Rivoli Realty: 15
- The Agency San Antonio: 11
- JT Realty & Associates: 9
- Mihara & Associates: 8
- Pax Realty: 8
- Proper Realty: 7
- McKinnon Real Estate: 6
- Exclusive Buyer's Realty Savannah: 4
- Heather Murphy Real Estate Group: 3
- Daniel Ravenel Sotheby’s International Realty: 3

Most rows are independent/local or boutique brokerages. Caveat: The Agency San Antonio is an independently operated boutique franchise brand, Heather Murphy Group is a boutique team affiliated with Keller Williams, and Daniel Ravenel is Sotheby’s-affiliated. Those 17 rows were retained because their rosters publicly verified the agents/contact data and (for HMG) buyer-specialist roles; they are not represented as independent brokerages.

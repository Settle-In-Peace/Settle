# Email Outreach Operating Kit
**Built 2026-12-18 · staged for owner approval — NOTHING sends externally until owner approves**

## Contents
- `sequences-fleet.md` — 4-touch sequences for carrier wave-2 fleet managers (Prime)
- `sequences-realtors.md` — 4-touch sequences for realtor wave-1 (Favestate)
- `sequences-dealers.md` — 4-touch sequences for BHPH dealers (Settle partners)
- `playbook.md` — the overseas hire's complete operating manual
- `tracker-template.csv` — the tracking spreadsheet structure
- `infrastructure-checklist.md` — domain/mailbox/warmup setup steps

## Hard rules baked into every template
- CAN-SPAM: physical postal address in every signature. Runtime `config.json`
  currently uses the portfolio Burbank address per segment; do not send if that
  owner decision changes without updating config.
- Recipient-specific signed one-click LeadOps unsubscribe link in every email;
  central suppressions are checked batch + per-send and honored permanently.
  (2026-12-20 compliance cutover; older copies of this README described a manual
  placeholder workflow.)
- Plain text only. No HTML, no images, no logos
- No links in touch 1; max one link touches 2-4
- Max 4 touches then permanent stop per contact
- Team/company voice — no founder personal name in mass templates;
  personalization = merge fields, not identity claims

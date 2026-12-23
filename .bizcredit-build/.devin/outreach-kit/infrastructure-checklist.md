# Outreach Infrastructure Checklist
Owner actions marked [OWNER]. Agent-doable marked [AGENT].

## 1. Mailing address — BLOCKING EVERYTHING [OWNER]
CAN-SPAM requires a physical postal address in every commercial email.
Options: (a) real address — free but public; (b) PO box ~$10-20/mo; (c) virtual mailbox
(Anytime Mailbox/iPostal1 ~$10/mo, gives a street-address-style address, scans mail).
Recommendation: virtual mailbox — doubles as business-registration separation.
Once decided, replace [MAILING ADDRESS] in all templates before first send.

## 2. Outreach domains [OWNER purchase, AGENT configure]
Buy 2-3 lookalike domains, never the transactional ones:
- e.g. tryprimetransit.com / getfavestate.com / settleinpeacepartners.com (~$12/yr each)
These send cold email; if one gets burned, transactional mail is untouched.

## 3. Mailboxes [OWNER pays, AGENT configures]
Google Workspace or Microsoft 365, ~$6/mailbox/mo. One per brand to start.
Warmup: week 1 = 10/day, week 2 = 20/day, week 3+ = 25-30/day max per mailbox.
NEVER jump volume faster — spam filters score sender reputation by history.

## 4. Authentication [AGENT]
SPF + DKIM + DMARC records on each outreach domain. Without these nothing lands.
Test with mail-tester.com before first real send — target 9/10+.

## 5. Sending identity [OWNER decision]
Templates sign with sender first name + company. Options: the hire's real name,
or a consistent persona. Real names of real people outperform. Decide before setup.

## 6. Tracker [AGENT]
tracker-template.csv in this kit — load into Google Sheets shared with the hire.
CRM (Settle leads table) is the system of record; the sheet is the daily work surface.

## 7. Resend is NOT part of this [STANDING RULE]
Cold outreach never flows through Resend — it protects welcome/verification/password
email deliverability fleet-wide. No exceptions regardless of volume convenience.

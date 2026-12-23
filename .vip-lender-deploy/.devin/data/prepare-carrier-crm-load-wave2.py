#!/usr/bin/env python3
"""Prepare production CRM SQL and print-ready call sheet for carrier-wave-2 (Prime Transit)."""
import csv
import json
import re
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent.parent
CALLSHEET = REPO / '.devin' / 'drafts' / 'carrier-outreach-wave2.md'
SELECTED = ROOT / 'carrier-wave2-selected.csv'
SQL = ROOT / 'carrier-wave2-crm-load.sql'
FINAL = ROOT / 'carrier-wave2-final.csv'
SUMMARY = ROOT / 'carrier-wave2-load-summary.json'
SOURCE = 'carrier-wave-2'
REP = 'REID01'
VERTICAL = 'fleet_manager'
TODAY = '2026-12-18'

FIELDS = ['state_target', 'metro', 'dot_number', 'mc_number', 'legal_name', 'dba_name', 'name',
          'phone', 'cell_phone', 'email', 'officer_1', 'officer_2', 'power_units', 'truck_units',
          'total_drivers', 'total_cdl', 'street_address', 'city', 'state', 'zip', 'add_date',
          'mcs150_date', 'mcs150_mileage', 'hm_ind', 'email_type', 'office_signal', 'officer_2_present', 'source_url', 'snapshot_url', 'source']


def q(s):
    if s is None or s == '':
        return 'NULL'
    return "'" + str(s).replace("'", "''") + "'"


def sqlval(v):
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, int):
        return str(v)
    return q(v)


def validate(rows):
    errs = []
    if len(rows) != 150:
        errs.append(f'expected 150 rows, got {len(rows)}')
    phones = [r['phone'] for r in rows]
    if len(set(phones)) != len(phones):
        errs.append('duplicate phones remain')
    for i, r in enumerate(rows, 1):
        if not re.fullmatch(r'\+1\d{10}', r.get('phone', '')):
            errs.append(f'row {i} bad phone {r.get("phone")}')
        if r.get('state') not in ('FL', 'TX', 'GA') or r.get('state') != r.get('state_target'):
            errs.append(f'row {i} state mismatch {r.get("name")}')
        if not r.get('power_units') or not (5 <= int(r['power_units']) <= 50):
            errs.append(f'row {i} power units out of range {r.get("name")}')
        if not r.get('legal_name'):
            errs.append(f'row {i} missing legal name')
        if r.get('email') and '@' not in r['email']:
            errs.append(f'row {i} malformed email')
    return errs


def make_notes(r):
    officer = r.get('officer_1') or ''
    officer_line = officer + ' (company officer per MCS-150 filing)' if officer else 'not on filing; ask for owner'
    email_line = r.get('email') or 'none on FMCSA filing — capture on first call'
    mc_line = r.get('mc_number') or 'USDOT only'
    return '\n'.join([
        f'[{TODAY}] B2B partner recruitment prospect — fleet/office decision-maker at a 5-50 power-unit carrier with interstate authority, wave-2 email-first outreach list (Prime Transit).',
        f'Metro: {r.get("metro")} | Email-first motion: carrier-filed email is the primary channel. Phone is a business filing number; manual dialing only, DNC-scrub before any autodialing.',
        f'Owner/officer: {officer_line}.',
        f'Fit evidence: FMCSA census shows active interstate for-hire authority ({mc_line}, USDOT {r.get("dot_number")}), {r.get("power_units")} power units, {r.get("total_drivers")} drivers, MCS-150 updated {r.get("mcs150_date")} — 5-50 unit fleet with office operations; email-type signal: {r.get("email_type") or "unknown"}.',
        'Source citations: FMCSA Company Census File (data.transportation.gov public dataset az4n-8mr2, updated daily by U.S. DOT) | SAFER snapshot: ' + (r.get('snapshot_url') or ''),
        'Email on filing: ' + email_line,
    ])


def make_sql(rows):
    cols = ['first_name', 'last_name', 'email', 'phone', 'state', 'zip', 'total_debt', 'debt_types', 'quality_score', 'quality_tier', 'is_verified', 'status', 'tcpa_consent', 'source', 'utm', 'sales_notes', 'street_address', 'city', 'company_name', 'contact_name', 'website', 'vertical', 'recruiting_rep_code', 'score_factors', 'match_reason']
    tuples = []
    for r in rows:
        quality = 90 if (r.get('email_type') == 'role-mailbox' and int(r['power_units']) >= 11) else 82 if r.get('office_signal') == 'True' else 70
        sf = {
            'b2bVertical': VERTICAL,
            'metro': r.get('metro'),
            'dotNumber': r.get('dot_number'),
            'mcNumber': r.get('mc_number'),
            'powerUnits': int(r['power_units']),
            'totalDrivers': r.get('total_drivers'),
            'mcs150Date': r.get('mcs150_date'),
            'officer': r.get('officer_1'),
            'emailOnFiling': r.get('email'),
            'emailType': r.get('email_type'),
            'officeSignal': r.get('office_signal'),
            'saferSnapshot': r.get('snapshot_url'),
            'censusSource': 'FMCSA Company Census File (data.transportation.gov az4n-8mr2)',
        }
        vals = [
            (r.get('legal_name') or '')[:100], '', r.get('email') or None, r['phone'], r['state'], r.get('zip') or None, None,
            'business', quality, 'partner-prospect', False, 'new', False, SOURCE,
            f'vertical:{VERTICAL};rep:{REP};metro:{r.get("metro")}', make_notes(r), r.get('street_address') or None,
            r.get('city') or None, r.get('name') or r.get('legal_name'), r.get('officer_1') or None, None, VERTICAL, REP,
            json.dumps(sf, ensure_ascii=False, separators=(',', ':')), 'b2b_partner_prospect',
        ]
        tuples.append('      (' + ', '.join(sqlval(v) for v in vals) + ')')
    values = ',\n'.join(tuples)
    return f'''-- carrier-wave-2 production CRM load generated {TODAY}
-- Idempotent by business phone: existing leads rows with the same phone are not duplicated.
INSERT INTO "leads" (
  "firstName", "lastName", "email", "phone", "state", "zipCode", "totalDebt", "debtTypes",
  "qualityScore", "qualityTier", "isVerified", "status", "tcpaConsent", "source", "utm",
  "sales_agent_id", "sales_agent_assigned_at", "sales_notes", "street_address", "city",
  "company_name", "contact_name", "website", "vertical", "recruiting_rep_code", "score_factors", "match_reason"
)
SELECT
  v.first_name, COALESCE(v.last_name, ''), v.email, v.phone, v.state, v.zip, v.total_debt::numeric, v.debt_types,
  v.quality_score, v.quality_tier, v.is_verified, v.status, v.tcpa_consent, v.source, v.utm,
  (SELECT "user_id" FROM "sales_reps" WHERE "rep_code" = 'REID01' AND "active" = true LIMIT 1),
  now(), v.sales_notes, v.street_address, v.city,
  v.company_name, v.contact_name, v.website, v.vertical, v.recruiting_rep_code, v.score_factors::json, v.match_reason
FROM (VALUES
{values}
) AS v({', '.join(cols)})
WHERE NOT EXISTS (
  SELECT 1 FROM "leads" existing WHERE existing."phone" = v.phone
);
'''


def write_call_sheet(rows):
    groups = collections.defaultdict(list)
    for r in rows:
        groups[(r['state_target'], r['metro'])].append(r)
    order = [
        ('FL', 'orlando', 'Orlando metro, Florida'), ('FL', 'tampa', 'Tampa metro, Florida'), ('FL', 'jacksonville', 'Jacksonville metro, Florida'),
        ('TX', 'houston', 'Houston metro, Texas'), ('TX', 'dallas', 'Dallas\u2013Fort Worth metro, Texas'),
        ('GA', 'atlanta', 'Atlanta metro, Georgia'), ('GA', 'macon', 'Macon / Middle Georgia'),
    ]
    lines = []
    lines += [
        '# Carrier Outreach Sheet \u2014 Prime Transit Fleet-Manager Wave 2 (EMAIL-FIRST)',
        '',
        f'**{len(rows)} fleet-office contacts at 5-50 power-unit carriers (active interstate authority) \u00b7 Florida, Texas, Georgia \u00b7 prepared {TODAY} \u00b7 source tag `carrier-wave-2` \u00b7 rep REID01**',
        '',
        '> INTERNAL SHEET \u2014 not for publication. CAN-SPAM/TCPA note: emails below were filed by the carriers themselves on their FMCSA MCS-150 registration. This wave is **B2B cold email to business mailboxes** \u2014 every send must include the Prime Transit mailing address and a working opt-out, and every opt-out is honored immediately. Phones are for manual follow-up dialing only; DNC-scrub before any autodialing or SMS.',
        '',
        '## 3-line email template (write TO the office manager, not the driver)',
        '',
        'Subject: dispatch + IFTA hours back for <Company>',
        '',
        '1. \u201cQuick question \u2014 how many office hours a week does your team lose to dispatch chaos, IFTA quarterly filings, and compliance paperwork for your <N>-truck fleet?\u201d',
        '2. \u201cPrime Transit takes that off your desk \u2014 dispatch support, IFTA prep, and compliance tracking built for fleets your size, priced per truck, no enterprise contract.\u201d',
        '3. \u201cWorth a 10-minute look? I can show you the dispatch board on one lane you actually run \u2014 reply here and I\u2019ll send times.\u201d',
        '',
        'Sign as: **Obdul Reid, Prime Transit** \u00b7 include business postal address + opt-out line in every send.',
        '',
        'Rows are sorted largest-fleet-first within each metro \u2014 bigger fleets are likelier to have a dedicated office reader. \u201cRole mailbox\u201d = dispatch@/info@/office@-style filing; \u201ccompany domain\u201d = non-free-provider domain on the carrier\u2019s own domain.',
        '',
    ]
    idx = 1
    for state, metro, label in order:
        rs = groups.get((state, metro), [])
        if not rs:
            continue
        rs.sort(key=lambda r: (-int(r['power_units']), r.get('city') or '', r.get('name') or ''))
        lines += [f'## {label} \u2014 {len(rs)} contacts', '']
        for r in rs:
            city = r.get('city') or metro.title()
            pu = r['power_units']
            drv = r.get('total_drivers') or '?'
            officer = r.get('officer_1') or 'office manager'
            etype = 'role mailbox' if r.get('email_type') == 'role-mailbox' else 'company domain' if r.get('email_type') == 'company-domain' else 'personal webmail'
            lines.append(f'{idx}. **{r["email"]}** \u2014 {r["name"]} \u2014 {city} \u2014 {pu} power units, {drv} drivers \u2014 officer: {officer} \u2014 {etype} \u2014 {r.get("mc_number") or "USDOT " + r.get("dot_number", "")} \u2014 phone {r["phone"]}')
            idx += 1
        lines.append('')
    lines += [
        '## Source / quality legend',
        '',
        '- All rows are real FMCSA census records: active operating authority (status A), interstate for-hire carriers (carrier operation A) with an MC/MX/FF docket, 5-50 power units, business phone on file, MCS-150 filing updated 2024 or later, zero phone overlap with wave 1.',
        '- CRM records carry the USDOT number, MC docket, fleet size, officer, email-on-filing, email-type classification, and the SAFER snapshot URL in `sales_notes` / `score_factors`.',
        '- Emails appear exactly as carriers filed them with FMCSA \u2014 none guessed or constructed. Role-mailbox/company-domain flags are heuristic: a company-domain mailbox can still be the owner\u2019s personal inbox at small fleets.',
        '- Census is self-reported and lags reality; expect some bounces/disconnects despite the recency filter \u2014 log them and move on.',
    ]
    CALLSHEET.write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main():
    rows = list(csv.DictReader(open(SELECTED, encoding='utf-8')))
    errs = validate(rows)
    if errs:
        print('VALIDATION FAILED')
        print('\n'.join(errs))
        raise SystemExit(1)
    # Final CSV = selected verbatim (collection is deterministic from public census).
    with open(FINAL, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=FIELDS, extrasaction='ignore')
        w.writeheader()
        w.writerows(rows)
    (ROOT / 'carrier-wave2-final.json').write_text(json.dumps(rows, indent=2, ensure_ascii=False), encoding='utf-8')
    SQL.write_text(make_sql(rows), encoding='utf-8')
    write_call_sheet(rows)
    counts = collections.Counter((r['state_target'], r['metro']) for r in rows)
    emails = sum(1 for r in rows if r.get('email'))
    officers = sum(1 for r in rows if r.get('officer_1'))
    pu_dist = collections.Counter('5-10' if int(r['power_units']) <= 10 else '11-20' if int(r['power_units']) <= 20 else '21-50' for r in rows)
    summary = {
        'rows': len(rows),
        'by_metro': {f'{k[0]}/{k[1]}': v for k, v in sorted(counts.items())},
        'emails_on_filing': emails,
        'officers_on_filing': officers,
        'power_unit_distribution': dict(pu_dist),
        'email_types': dict(collections.Counter(r.get('email_type') for r in rows)),
        'office_signal_rows': sum(1 for r in rows if r.get('office_signal') == 'True'),
        'officers_with_second': sum(1 for r in rows if r.get('officer_2_present') == 'True'),
        'wave1_phone_overlap': sum(1 for r in rows if r['phone'] in {w['phone'] for w in csv.DictReader(open(ROOT / 'carrier-wave1-final.csv', encoding='utf-8'))}),
        'sql': str(SQL),
        'call_sheet': str(CALLSHEET),
    }
    SUMMARY.write_text(json.dumps(summary, indent=2), encoding='utf-8')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Prepare production CRM SQL and print-ready call sheet for carrier-wave-1 (Prime Transit)."""
import csv
import json
import re
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent.parent
CALLSHEET = REPO / '.devin' / 'drafts' / 'carrier-call-sheet-wave1.md'
SELECTED = ROOT / 'carrier-wave1-selected.csv'
SQL = ROOT / 'carrier-wave1-crm-load.sql'
FINAL = ROOT / 'carrier-wave1-final.csv'
SUMMARY = ROOT / 'carrier-wave1-load-summary.json'
SOURCE = 'carrier-wave-1'
REP = 'REID01'
VERTICAL = 'trucking_carrier'
TODAY = '2026-12-18'

FIELDS = ['state_target', 'metro', 'dot_number', 'mc_number', 'legal_name', 'dba_name', 'name',
          'phone', 'cell_phone', 'email', 'officer_1', 'officer_2', 'power_units', 'truck_units',
          'total_drivers', 'total_cdl', 'street_address', 'city', 'state', 'zip', 'add_date',
          'mcs150_date', 'mcs150_mileage', 'hm_ind', 'source_url', 'snapshot_url', 'source']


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
        if not r.get('power_units') or not (1 <= int(r['power_units']) <= 20):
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
        f'[{TODAY}] B2B partner recruitment prospect — small trucking carrier / owner-operator with interstate authority, first-wave outbound call list (Prime Transit).',
        f'Metro: {r.get("metro")} | Business phone only; first-wave motion is manual B2B dialing. DNC-scrub before any autodialing.',
        f'Owner/officer: {officer_line}.',
        f'Fit evidence: FMCSA census shows active interstate for-hire authority ({mc_line}, USDOT {r.get("dot_number")}), {r.get("power_units")} power units, {r.get("total_drivers")} drivers, MCS-150 updated {r.get("mcs150_date")} — squarely in the 1-20 unit owner-operator segment.',
        'Source citations: FMCSA Company Census File (data.transportation.gov public dataset az4n-8mr2, updated daily by U.S. DOT) | SAFER snapshot: ' + (r.get('snapshot_url') or ''),
        'Email on filing: ' + email_line,
    ])


def make_sql(rows):
    cols = ['first_name', 'last_name', 'email', 'phone', 'state', 'zip', 'total_debt', 'debt_types', 'quality_score', 'quality_tier', 'is_verified', 'status', 'tcpa_consent', 'source', 'utm', 'sales_notes', 'street_address', 'city', 'company_name', 'contact_name', 'website', 'vertical', 'recruiting_rep_code', 'score_factors', 'match_reason']
    tuples = []
    for r in rows:
        quality = 90 if (r.get('email') and int(r['power_units']) <= 5) else 82 if int(r['power_units']) <= 5 else 74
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
    return f'''-- carrier-wave-1 production CRM load generated {TODAY}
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
        ('TX', 'houston', 'Houston metro, Texas'), ('TX', 'dallas', 'Dallas–Fort Worth metro, Texas'),
        ('GA', 'atlanta', 'Atlanta metro, Georgia'), ('GA', 'macon', 'Macon / Middle Georgia'),
    ]
    lines = []
    lines += [
        '# Carrier Call Sheet — Prime Transit Partner Recruitment Wave 1',
        '',
        f'**{len(rows)} small trucking carriers / owner-operators (1-20 power units, active interstate authority) · Florida, Texas, Georgia · prepared {TODAY} · source tag `carrier-wave-1` · rep REID01**',
        '',
        '> INTERNAL SALES SHEET — not for publication. TCPA/DNC note: these are B2B business numbers filed with FMCSA and the first-wave motion is **manual dialing only**. Some small carriers file a personal cell as their business line — scrub every number against applicable DNC lists before any autodialer, prerecorded voice, SMS, or texting use; honor any opt-out immediately.',
        '',
        '## 3-line opener (dispatch chaos / IFTA / compliance paperwork)',
        '',
        '1. “How many evenings a week are you losing to dispatch chaos, IFTA paperwork, and compliance files instead of driving or resting?”',
        '2. “Prime Transit takes that off your plate — dispatch support, IFTA prep, and compliance tracking built for one-to-twenty-truck operations, not mega-fleets.”',
        '3. “The first month is free and setup takes minutes; the ask is simply letting us show you the dispatch board on one real lane you run.”',
        '',
        'Ask for: **the owner** (officer name below is from the carrier\'s own MCS-150 filing where available). Fleet and authority data are quoted verbatim from the FMCSA Company Census File.',
        '',
    ]
    idx = 1
    for state, metro, label in order:
        rs = groups.get((state, metro), [])
        if not rs:
            continue
        rs.sort(key=lambda r: (r.get('city') or '', r.get('name') or ''))
        lines += [f'## {label} — {len(rs)} contacts', '']
        for r in rs:
            city = r.get('city') or metro.title()
            pu = r['power_units']
            drv = r.get('total_drivers') or '?'
            officer = r.get('officer_1') or 'ask for owner'
            email_bit = f' — email on filing: {r["email"]}' if r.get('email') else ''
            lines.append(f'{idx}. **{r["name"]}** — {r["phone"]} — {city} — {pu} power unit{"s" if pu != "1" else ""}, {drv} driver{"s" if drv != "1" else ""}, {r.get("mc_number") or "USDOT " + r.get("dot_number", "")} — officer: {officer}{email_bit}')
            idx += 1
        lines.append('')
    lines += [
        '## Source / quality legend',
        '',
        '- All rows are real FMCSA census records: active operating authority (status A), interstate for-hire carriers (carrier operation A) with an MC/MX/FF docket, 1-20 power units, business phone on file, and an MCS-150 filing updated in 2024 or later.',
        '- CRM records carry the USDOT number, MC docket, fleet size, officer, email-on-filing, and the SAFER snapshot URL in `sales_notes` / `score_factors`.',
        '- Census records are self-reported by carriers and lag reality; a small share of numbers will be disconnected despite the recency filter — treat wrong numbers as normal churn, note them, and move on.',
        '- Emails appear only where the carrier itself filed one with FMCSA — none were guessed or constructed.',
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
    (ROOT / 'carrier-wave1-final.json').write_text(json.dumps(rows, indent=2, ensure_ascii=False), encoding='utf-8')
    SQL.write_text(make_sql(rows), encoding='utf-8')
    write_call_sheet(rows)
    counts = collections.Counter((r['state_target'], r['metro']) for r in rows)
    emails = sum(1 for r in rows if r.get('email'))
    officers = sum(1 for r in rows if r.get('officer_1'))
    pu_dist = collections.Counter('1-2' if int(r['power_units']) <= 2 else '3-5' if int(r['power_units']) <= 5 else '6-20' for r in rows)
    summary = {
        'rows': len(rows),
        'by_metro': {f'{k[0]}/{k[1]}': v for k, v in sorted(counts.items())},
        'emails_on_filing': emails,
        'officers_on_filing': officers,
        'power_unit_distribution': dict(pu_dist),
        'sql': str(SQL),
        'call_sheet': str(CALLSHEET),
    }
    SUMMARY.write_text(json.dumps(summary, indent=2), encoding='utf-8')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Prepare production CRM SQL and email-first outreach sheet for realtor-wave-1."""
import csv
import json
import re
import collections
from pathlib import Path

ROOT=Path(__file__).resolve().parent
REPO=ROOT.parent.parent
SELECTED=ROOT/'realtor-wave1-selected.csv'
FINAL=ROOT/'realtor-wave1-final.csv'
FINAL_JSON=ROOT/'realtor-wave1-final.json'
SQL=ROOT/'realtor-wave1-crm-load.sql'
SUMMARY=ROOT/'realtor-wave1-load-summary.json'
SHEET=REPO/'.devin'/'drafts'/'realtor-outreach-wave1.md'
COVERAGE=ROOT/'realtor-wave1-coverage-report.md'
SOURCE='realtor-wave-1'
REP='REID01'
SALES_AGENT_ID='86c733a7-81c8-42fc-85d6-eab5a562b619'
VERTICAL='realtor'
TODAY='2026-12-18'

def q(s):
    if s is None or s=='': return 'NULL'
    return "'"+str(s).replace("'","''")+"'"

def sqlval(v):
    if isinstance(v,bool): return 'true' if v else 'false'
    if isinstance(v,int): return str(v)
    return q(v)

def split_name(name):
    parts=(name or '').split()
    if len(parts)==1: return parts[0],''
    return parts[0],' '.join(parts[1:])

def trim(s,n=170):
    s=re.sub(r'\s+',' ',s or '').strip()
    return s if len(s)<=n else s[:n-1].rstrip()+'…'

def validate(rows):
    errs=[]
    if len(rows)!=150: errs.append(f'expected 150 rows, got {len(rows)}')
    counts=collections.Counter(r['state_target'] for r in rows)
    if counts!=collections.Counter({'FL':50,'TX':50,'GA':50}): errs.append(f'state counts wrong: {dict(counts)}')
    emails=[r['email'].lower() for r in rows]
    phones=[r['phone'] for r in rows]
    if len(set(emails))!=len(emails): errs.append('duplicate emails remain')
    if len(set(phones))!=len(phones): errs.append('duplicate phones remain')
    for i,r in enumerate(rows,1):
        if not r.get('email') and not r.get('phone'): errs.append(f'row {i} has neither email nor phone')
        if not re.fullmatch(r'[A-Za-z0-9._%+\'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',r.get('email','')): errs.append(f'row {i} malformed email {r.get("email")}')
        if not re.fullmatch(r'\+1\d{10}',r.get('phone','')): errs.append(f'row {i} bad/missing phone {r.get("phone")}')
        if r.get('state') not in ('FL','TX','GA') or r.get('state')!=r.get('state_target'): errs.append(f'row {i} state mismatch')
        if not r.get('source_url','').startswith('http'): errs.append(f'row {i} missing source citation')
        if r.get('email_quality')!='verified-published-email': errs.append(f'row {i} email not marked published')
    return errs

def make_notes(r):
    lic=('roster-published license '+r['license_number']) if r.get('license_number') else 'license number not shown in cited roster extract'
    return '\n'.join([
        f'[{TODAY}] B2B partner-recruitment prospect — real estate agent/realtor, email-first Favestate wave.',
        f'Metro: {r.get("metro")} | Published business contact. First-wave motion is manual one-to-one B2B email; honor opt-out immediately and do not use consumer-credit advice language.',
        f'Agent: {r.get("name")} at {r.get("brokerage")} ({lic}).',
        'Target-fit evidence: '+(r.get('target_fit') or 'buyer/seller residential agent'),
        'Roster evidence excerpt: '+trim(r.get('role_evidence'),420),
        f'Email provenance: {r.get("email")} was published on the cited public roster/profile ({r.get("email_method")}); not pattern-guessed. Deliverability not asserted.',
        f'Phone provenance: {r.get("phone")} published on the same public roster/profile ({r.get("phone_type")}).',
        'Source citation: '+r.get('source_url',''),
        'Brokerage site: '+r.get('brokerage_website',''),
    ])

def quality(r):
    score=91
    if any(x in r.get('target_fit','').lower() for x in ['buyer-representation','exclusive-buyer-agent','first-time-buyer']): score+=3
    if r.get('email_method')=='mailto-published': score+=1
    if r.get('license_number'): score+=1
    return min(score,96)

def make_sql(rows):
    cols=['first_name','last_name','email','phone','state','zip','total_debt','debt_types','quality_score','quality_tier','is_verified','status','tcpa_consent','source','utm','sales_notes','street_address','city','company_name','contact_name','website','vertical','recruiting_rep_code','score_factors','match_reason']
    tuples=[]
    for r in rows:
        first,last=split_name(r['name'])
        sf={
            'b2bVertical':VERTICAL,
            'metro':r.get('metro'),
            'emailQuality':r.get('email_quality'),
            'emailMethod':r.get('email_method'),
            'emailPublishedVerbatim':True,
            'deliverabilityVerified':False,
            'phoneType':r.get('phone_type'),
            'licenseNumberPublished':r.get('license_number') or None,
            'targetFit':r.get('target_fit'),
            'rosterEvidence':trim(r.get('role_evidence'),500),
            'sourceUrl':r.get('source_url'),
            'sourceLabel':r.get('source'),
        }
        vals=[
            first,last,r['email'],r['phone'],r['state'],None,None,'business',quality(r),'partner-prospect',False,'new',False,SOURCE,
            f'vertical:{VERTICAL};rep:{REP};metro:{r.get("metro")}',make_notes(r),None,r.get('city') or None,
            r.get('brokerage'),r.get('name'),r.get('brokerage_website'),VERTICAL,REP,json.dumps(sf,ensure_ascii=False,separators=(',',':')),'b2b_partner_prospect'
        ]
        tuples.append('      ('+', '.join(sqlval(v) for v in vals)+')')
    values=',\n'.join(tuples)
    return f'''-- realtor-wave-1 production CRM load generated {TODAY}
-- Idempotent by published email: rerunning does not duplicate realtor prospects.
-- Phone is unique within this wave but is not used as the global conflict key because
-- future phone-less email-first realtor rows may validly share an office phone.
INSERT INTO "leads" (
  "firstName", "lastName", "email", "phone", "state", "zipCode", "totalDebt", "debtTypes",
  "qualityScore", "qualityTier", "isVerified", "status", "tcpaConsent", "source", "utm",
  "sales_agent_id", "sales_agent_assigned_at", "sales_notes", "street_address", "city",
  "company_name", "contact_name", "website", "vertical", "recruiting_rep_code", "score_factors", "match_reason"
)
SELECT
  v.first_name, COALESCE(v.last_name, ''), v.email, v.phone, v.state, v.zip, v.total_debt::numeric, v.debt_types,
  v.quality_score, v.quality_tier, v.is_verified, v.status, v.tcpa_consent, v.source, v.utm,
  '{SALES_AGENT_ID}'::uuid,
  now(), v.sales_notes, v.street_address, v.city,
  v.company_name, v.contact_name, v.website, v.vertical, v.recruiting_rep_code, v.score_factors::json, v.match_reason
FROM (VALUES
{values}
) AS v({', '.join(cols)})
WHERE NOT EXISTS (
  SELECT 1 FROM "leads" existing
  WHERE v.email IS NOT NULL AND lower(COALESCE(existing."email",'')) = lower(v.email)
);
'''

def write_sheet(rows):
    groups=collections.defaultdict(list)
    for r in rows: groups[(r['state_target'],r['metro'])].append(r)
    order=[
        ('FL','orlando','Orlando, Florida'),('FL','tampa','Tampa, Florida'),('FL','jacksonville','Jacksonville, Florida'),
        ('TX','houston','Houston, Texas'),('TX','dallas','Dallas/Fort Worth, Texas'),('TX','san-antonio','San Antonio, Texas'),
        ('GA','atlanta','Metro Atlanta, Georgia'),('GA','macon','Macon / Middle Georgia'),('GA','savannah','Savannah, Georgia')]
    lines=[
        '# Realtor Outreach Wave 1 — Favestate (email-first draft)',
        '',
        f'**{len(rows)} real-estate agents · 50 FL / 50 TX / 50 GA · every row has a published email and phone · prepared {TODAY} · CRM source `realtor-wave-1` · rep REID01**',
        '',
        '> INTERNAL DRAFT — owner approval is required before any email is sent. This sheet is not an authorization to launch a campaign. Use manual one-to-one B2B email, include accurate sender identity/postal address and opt-out handling, and honor opt-outs immediately.',
        '',
        '## 3-line email intro template',
        '',
        '**Subject options:** `A free buyer-recovery tool for your credit-challenged clients` / `Keep the buyers you have to turn away`',
        '',
        '1. Hi {first_name} — I’m reaching out from Favestate because you publicly list your real-estate contact for buyer/seller work in {city}; we’re building a free agent partner network for buyers who are not mortgage-ready today.',
        '2. Favestate gives credit-challenged and first-time buyers practical next-step tools while keeping the agent relationship warm, so a hard “not yet” does not have to become a permanent goodbye.',
        '3. It is free for agents to join; if you work with buyers like this in {metro}, would you be open to a 10-minute look at whether the pilot fits your pipeline?',
        '',
        'Optional proof/close line: “No consumer credit advice is required from you — the agent simply refers the buyer and can re-engage when readiness improves.”',
        '',
        '## Evidence / quality notes',
        '',
        '- Every email below was copied from a public roster/profile where the agent or brokerage published it; none was pattern-guessed. `cf-obfuscated-published` means the site used Cloudflare’s standard public email-protection encoding on its own contact link.',
        '- “Published” does not mean deliverability-verified; no validation emails were sent. CRM notes carry the exact citation and roster evidence excerpt.',
        '- Rows are weighted toward independent/local and boutique brokerages. A small minority are local boutique teams/franchise affiliates where the roster was unusually strong on buyer representation; this is disclosed in the coverage report.',
        '',
    ]
    idx=1
    for state,metro,label in order:
        rs=groups.get((state,metro),[])
        if not rs: continue
        lines += [f'## {label} — {len(rs)} contacts','']
        for r in rs:
            fit='buyer-specialty evidence' if any(x in r.get('target_fit','').lower() for x in ['buyer-representation','exclusive-buyer-agent','first-time-buyer']) else 'general residential buyer/seller agent'
            lic=f" · license {r['license_number']}" if r.get('license_number') else ''
            lines.append(f"{idx}. **{r['name']}** — **{r['email']}** — {r['phone']} — {r['brokerage']}, {r['city']} — {fit}{lic} — [source]({r['source_url']})")
            idx+=1
        lines.append('')
    lines += [
        '## Suppression / dedupe rule',
        '',
        '- Suppress any existing CRM customer, prior opt-out, or same-email contact before use. This wave itself is unique by both email and phone (150/150 unique each).',
        '- Do not send bulk/sequence email until the owner explicitly approves copy, sender identity, volume, and suppression logic.',
    ]
    SHEET.parent.mkdir(parents=True,exist_ok=True)
    SHEET.write_text('\n'.join(lines)+'\n',encoding='utf-8')

def write_coverage(rows,stats):
    counts=collections.Counter(r['state_target'] for r in rows)
    metro=collections.Counter((r['state_target'],r['metro']) for r in rows)
    methods=collections.Counter(r['email_method'] for r in rows)
    brokerage=collections.Counter(r['brokerage'] for r in rows)
    lines=[
        '# Realtor wave-1 honest coverage report',
        '',
        f'Generated {TODAY}. Final rows: **{len(rows)}**. Emails: **{sum(bool(r["email"]) for r in rows)}**; phones: **{sum(bool(r["phone"]) for r in rows)}**. Unique emails: **{len({r["email"].lower() for r in rows})}**; unique phones: **{len({r["phone"] for r in rows})}**.',
        '',
        '## What worked',
        '',
        '1. **Small/independent brokerage public rosters worked best.** They publish agent names, roles, direct emails, phones, and often license numbers in one place. Examples used: AROD Partners, Mihara & Associates, JT Realty, CrossView, Mod Realty, Pax, McKinnon, Proper, Red Barn, Rivoli, Exclusive Buyer’s Realty.',
        '2. **Buyer-focused roster pages worked especially well in Savannah.** Exclusive Buyer’s Realty is a buyer-only brokerage and its individual profile pages publish direct phone numbers; Heather Murphy Group publicly labels buyer specialists.',
        '3. **Cloudflare email-protection did not block collection.** Where the site itself used the standard `data-cfemail` / `email-protection#` public encoding, the collector decoded the site-published contact link. This is not guessing; the encoded value is present in the public HTML and intended for visitors.',
        '',
        '## State-registry investigation (authoritative, but not email-first)',
        '',
        '- **Florida DBPR**: public weekly licensee CSVs are available and authoritative for license status/name/address/employer, but the documented layout does not include agent email or phone. Useful for validation, not for email-first outreach. Live search is not practical as a 150-row contact source.',
        '- **Texas TREC / Texas open-data portal**: public daily broker/sales-agent dataset is authoritative for license status and sponsor relationships, but does not publish agent emails/phones in the available columns. Useful for validation, not contact collection.',
        '- **Georgia GREC**: the statewide licensee database is a paid monthly extract (published order form: $200). Public lookup can verify individual licenses but is not a bulk public email source; no purchase was made.',
        '- Consequently the wave uses public roster/profile contact data as the contact source and preserves roster-published license numbers when present (28 rows). Rows are not represented as registry-verified.',
        '',
        '## Sources that hit walls / were not used',
        '',
        '- `realtor.com` returned HTTP 429 during a low-volume probe; not used.',
        '- Zillow professional pages returned HTTP 403; not used.',
        '- Orlando NAREB directory exposed an “E-mail” link but not reliably machine-readable addresses in the public HTML; not used because the no-fabrication rule controlled.',
        '- Future Home Realty’s very large table was technically collectable, but the wave favored smaller boutique Tampa brokerages (Mihara + JT Realty) after review.',
        '',
        '## Coverage by state/metro',
        '',
    ]
    for k,v in sorted(metro.items()): lines.append(f'- {k[0]} / {k[1]}: {v}')
    lines += ['','## Email evidence quality','']
    for k,v in sorted(methods.items()): lines.append(f'- {k}: {v}')
    lines += [
        '',
        'All 150 rows have `verified-published-email` quality, meaning the exact email was copied from the cited public roster/profile. This label does **not** mean inbox placement or deliverability was tested; no messages were sent.',
        '',
        '## Brokerage mix (honest independence caveat)',
        '',
    ]
    for k,v in brokerage.most_common(): lines.append(f'- {k}: {v}')
    lines += [
        '',
        'Most rows are independent/local or boutique brokerages. Caveat: The Agency San Antonio is an independently operated boutique franchise brand, Heather Murphy Group is a boutique team affiliated with Keller Williams, and Daniel Ravenel is Sotheby’s-affiliated. Those 17 rows were retained because their rosters publicly verified the agents/contact data and (for HMG) buyer-specialist roles; they are not represented as independent brokerages.',
    ]
    COVERAGE.write_text('\n'.join(lines)+'\n',encoding='utf-8')

def main():
    rows=list(csv.DictReader(open(SELECTED,encoding='utf-8')))
    errs=validate(rows)
    if errs:
        print('VALIDATION FAILED'); print('\n'.join(errs)); raise SystemExit(1)
    fields=list(rows[0].keys())
    with open(FINAL,'w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
    FINAL_JSON.write_text(json.dumps(rows,indent=2,ensure_ascii=False),encoding='utf-8')
    SQL.write_text(make_sql(rows),encoding='utf-8')
    write_sheet(rows)
    stats=json.loads((ROOT/'realtor-wave1-collection-stats.json').read_text()) if (ROOT/'realtor-wave1-collection-stats.json').exists() else {}
    write_coverage(rows,stats)
    metro=collections.Counter((r['state_target'],r['metro']) for r in rows)
    methods=collections.Counter(r['email_method'] for r in rows)
    summary={
        'rows':len(rows),
        'by_state':dict(collections.Counter(r['state_target'] for r in rows)),
        'by_metro':{f'{k[0]}/{k[1]}':v for k,v in sorted(metro.items())},
        'with_email':sum(bool(r['email']) for r in rows),
        'with_phone':sum(bool(r['phone']) for r in rows),
        'unique_emails':len({r['email'].lower() for r in rows}),
        'unique_phones':len({r['phone'] for r in rows}),
        'email_quality':dict(collections.Counter(r['email_quality'] for r in rows)),
        'email_methods':dict(methods),
        'license_number_rows':sum(bool(r['license_number']) for r in rows),
        'sql':str(SQL),'outreach_sheet':str(SHEET),'coverage_report':str(COVERAGE),
    }
    SUMMARY.write_text(json.dumps(summary,indent=2),encoding='utf-8')
    print(json.dumps(summary,indent=2))

if __name__=='__main__': main()

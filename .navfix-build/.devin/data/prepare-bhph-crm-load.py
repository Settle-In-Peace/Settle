#!/usr/bin/env python3
"""Prepare production CRM SQL and print-ready call sheet for bhph-wave-1."""
import csv
import json
import re
import collections
from pathlib import Path

ROOT=Path(__file__).resolve().parent
REPO=ROOT.parent.parent
CALLSHEET=REPO/'.devin'/'drafts'/'dealer-call-sheet-wave1.md'
FINAL=ROOT/'bhph-wave1-final.csv'
SQL=ROOT/'bhph-wave1-crm-load.sql'
SUMMARY=ROOT/'bhph-wave1-load-summary.json'
SOURCE='bhph-wave-1'
REP='REID01'
VERTICAL='auto_dealer'
TODAY='2026-12-18'


def q(s):
    if s is None or s=='': return 'NULL'
    return "'" + str(s).replace("'","''") + "'"

def evidence_rank(r):
    ev=(r.get('financing_evidence') or '').lower()
    if r.get('direct_verification')=='direct-site-signal-found': return 3
    if ev.startswith('yes.'): return 3
    if ev.startswith('not confirmed'): return 2
    return 1

def trim_evidence(s,n=145):
    s=re.sub(r'\s+',' ',s or '').strip()
    # Drop provenance suffix on the one-line sheet; full citation lives in CRM notes.
    s=re.sub(r' \[BHPH Finder listing description; dealer website not independently readable by directory\]$','',s)
    if len(s)>n: s=s[:n-1].rstrip()+'…'
    return s

def validate(rows):
    errs=[]
    if len(rows)!=150: errs.append(f'expected 150 rows, got {len(rows)}')
    phones=[r['phone'] for r in rows]
    if len(set(phones))!=len(phones): errs.append('duplicate phones remain')
    for i,r in enumerate(rows,1):
        if not re.fullmatch(r'\+1\d{10}',r.get('phone','')): errs.append(f'row {i} bad phone {r.get("phone")}')
        if r.get('state') not in ('FL','TX','GA') or r.get('state')!=r.get('state_target'): errs.append(f'row {i} state mismatch {r.get("name")}')
        if not r.get('evidence_quote'): errs.append(f'row {i} missing evidence {r.get("name")}')
        if not r.get('company_name') and not r.get('name'): errs.append(f'row {i} missing business name')
    return errs

def make_notes(r):
    website=r.get('website') or 'not published in cited source'
    contact=r.get('contact_name') or ''
    contact_line=contact if contact else 'not publicly visible in cited source; ask for owner/GM'
    citations=[]
    if r.get('detail_url'): citations.append('BHPH Finder detail: '+r['detail_url'])
    if r.get('source_url'): citations.append('BHPH Finder list: '+r['source_url'])
    if r.get('direct_source_url'): citations.append('direct dealer page scanned: '+r['direct_source_url'])
    return '\n'.join([
        f'[{TODAY}] B2B partner recruitment prospect — independent/BHPH auto dealer, first-wave outbound call list.',
        f'Metro: {r.get("metro")} | Business phone only; first-wave motion is manual B2B dialing. DNC-scrub before any autodialing.',
        f'Owner/GM: {contact_line}.',
        'Subprime positioning evidence: '+(r.get('evidence_quote') or ''),
        'Source citations: '+(' | '.join(citations) if citations else (r.get('source') or 'public directory')),
        'Dealer website: '+website,
    ])

def make_sql(rows):
    cols=['first_name','last_name','email','phone','state','zip','total_debt','debt_types','quality_score','quality_tier','is_verified','status','tcpa_consent','source','utm','sales_notes','street_address','city','company_name','contact_name','website','vertical','recruiting_rep_code','score_factors','match_reason']
    tuples=[]
    for r in rows:
        rank=evidence_rank(r)
        quality={3:88,2:78,1:65}[rank]
        sf={
            'b2bVertical':VERTICAL,
            'metro':r.get('metro'),
            'evidenceRank':rank,
            'evidence':(r.get('evidence_quote') or '')[:500],
            'directoryDetail':r.get('detail_url'),
            'directoryList':r.get('source_url'),
            'directVerification':r.get('direct_verification'),
            'phoneSeenOnScannedSite':r.get('phone_seen_on_scanned_site'),
            'sourceTerms':r.get('source_terms'),
        }
        first=(r.get('company_name') or r.get('name') or '')[:100]
        vals=[
            first,'',None,r['phone'],r['state'],r.get('zip') or None,None,'business',quality,'partner-prospect',False,'new',False,SOURCE,
            f'vertical:{VERTICAL};rep:{REP};metro:{r.get("metro")}',make_notes(r),r.get('street_address') or None,r.get('city') or None,
            r.get('company_name') or r.get('name'),r.get('contact_name') or None,r.get('website') or None,VERTICAL,REP,json.dumps(sf,ensure_ascii=False,separators=(',',':')),'b2b_partner_prospect'
        ]
        tuples.append('      ('+', '.join(q(v) if not isinstance(v,(int,bool)) else ('true' if v is True else 'false' if v is False else str(v)) for v in vals)+')')
    values=',\n'.join(tuples)
    colsql=', '.join('v.'+c for c in cols)
    return f'''-- bhph-wave-1 production CRM load generated {TODAY}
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
    groups=collections.defaultdict(list)
    for r in rows: groups[(r['state_target'],r['metro'])].append(r)
    order=[('FL','orlando','Orlando, Florida'),('FL','tampa','Tampa, Florida'),('FL','jacksonville','Jacksonville, Florida'),('TX','houston','Houston, Texas'),('TX','dallas','Dallas, Texas'),('TX','san-antonio','San Antonio, Texas'),('GA','atlanta','Atlanta, Georgia'),('GA','columbus','Columbus, Georgia'),('GA','macon','Macon, Georgia'),('GA','savannah','Savannah, Georgia'),('GA','warner-robins','Warner Robins / Middle Georgia')]
    lines=[]
    lines += [
        '# Dealer Call Sheet — BHPH Partner Recruitment Wave 1',
        '',
        f'**{len(rows)} independent/BHPH dealer-group contacts · Florida, Texas, Georgia · prepared {TODAY} · source tag `bhph-wave-1` · rep REID01**',
        '',
        '> INTERNAL SALES SHEET — not for publication. TCPA/DNC note: these are B2B business numbers and the first-wave motion is **manual dialing only**. Scrub every number against applicable DNC lists before any autodialer, prerecorded voice, SMS, or texting use; honor any opt-out immediately.',
        '',
        '## 3-line opener (from rep notes)',
        '',
        '1. “How many buyers did you decline last month?”',
        '2. “We help those declined buyers come back ready — free consumer-directed credit-dispute software for them, progress signals for you.”',
        '3. “The pilot is free and setup takes four minutes; the ask is simply handing the next declined buyer your referral link instead of a goodbye.”',
        '',
        'Ask for: **owner or GM**. Evidence wording below is quoted/cited from the public dealer website or public directory listing captured in CRM notes.',
        '',
    ]
    idx=1
    for state,metro,label in order:
        rs=groups.get((state,metro),[])
        if not rs: continue
        rs.sort(key=lambda r:(r.get('city') or '',r.get('name') or ''))
        lines += [f'## {label} — {len(rs)} contacts','']
        for r in rs:
            city=r.get('city') or metro.title()
            ev=trim_evidence(r.get('evidence_quote',''))
            lines.append(f'{idx}. **{r["name"]}** — {r["phone"]} — {city} — “{ev}”')
            idx+=1
        lines.append('')
    lines += [
        '## Source / quality legend',
        '',
        '- CRM records carry the full citation URL(s) in `sales_notes` and structured metadata in `score_factors`.',
        '- Evidence precedence: (1) direct dealer website excerpt, (2) BHPH Finder detail page stating terms the dealer website advertised, (3) explicit BHPH Finder metro-listing description when the directory could not read the dealer website.',
        '- No owner/GM names are guessed. If the source did not publicly publish a decision-maker, CRM notes say to ask for the owner/GM.',
    ]
    CALLSHEET.write_text('\n'.join(lines)+'\n',encoding='utf-8')

def main():
    rows=list(csv.DictReader(open(FINAL,encoding='utf-8')))
    for r in rows:
        r['company_name']=r.get('company_name') or r.get('name')
    errs=validate(rows)
    if errs:
        print('VALIDATION FAILED'); print('\n'.join(errs)); raise SystemExit(1)
    SQL.write_text(make_sql(rows),encoding='utf-8')
    write_call_sheet(rows)
    counts=collections.Counter((r['state_target'],r['metro']) for r in rows)
    ev=collections.Counter('direct-site' if r.get('direct_verification')=='direct-site-signal-found' else 'dealer-site-via-directory' if (r.get('financing_evidence','').lower().startswith(('yes','not confirmed'))) else 'directory-listing-only' for r in rows)
    summary={'rows':len(rows),'by_metro':{f'{k[0]}/{k[1]}':v for k,v in sorted(counts.items())},'evidence_quality':dict(ev),'sql':str(SQL),'call_sheet':str(CALLSHEET)}
    SUMMARY.write_text(json.dumps(summary,indent=2),encoding='utf-8')
    print(json.dumps(summary,indent=2))

if __name__=='__main__': main()

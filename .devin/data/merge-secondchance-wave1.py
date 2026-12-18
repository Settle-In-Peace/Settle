#!/usr/bin/env python3
"""Merge SecondChanceInfo verified dealer listings into the wave-1 final set.

SecondChanceInfo states that its verified listings are compiled from dealer
websites and listing platforms and that the “Advertises” text carries only terms
each dealer explicitly advertises. We use it as an independent corroborating
source and as a replacement source for weaker directory-only rows.
"""
import csv, html, json, re, urllib.request, collections
from pathlib import Path

ROOT=Path(__file__).resolve().parent
PAGES={
 ('FL','orlando'):'https://secondchanceinfo.com/transportation/buy-here-pay-here/orlando-fl',
 ('FL','tampa'):'https://secondchanceinfo.com/transportation/buy-here-pay-here/tampa-fl',
 ('FL','jacksonville'):'https://secondchanceinfo.com/transportation/buy-here-pay-here/jacksonville-fl',
 ('TX','houston'):'https://secondchanceinfo.com/transportation/buy-here-pay-here/houston-tx',
 ('TX','dallas'):'https://secondchanceinfo.com/transportation/buy-here-pay-here/dallas-tx',
 ('TX','san-antonio'):'https://secondchanceinfo.com/transportation/buy-here-pay-here/san-antonio-tx',
 ('GA','atlanta'):'https://secondchanceinfo.com/transportation/buy-here-pay-here/atlanta-ga',
}
UA='SettleInPeace-B2B-partner-research/1.0 (public directory curation)'
LEGAL_WORDS={'inc','llc','corp','corporation','co','company','ltd','llp','usa'}
EXCLUDE_RE=re.compile(r'drivetime|byrider|ok\s*carz|car-?mart|carmax|carvana|echopark|autonation|enterprise|hertz|pars car sales|drive\s+casa|\bchain\b',re.I)

def canon(name):
 x=name.lower().replace('&',' and ')
 x=re.sub(r'\s+-\s+.*$','',x)
 x=re.sub(r'\b(buy here pay here|used cars?|pre-?owned cars?|preowned cars?)\b',' ',x)
 x=re.sub(r'[^a-z0-9 ]',' ',x)
 return ''.join(w for w in x.split() if w not in LEGAL_WORDS)

def strip(x): return re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>',' ',x))).strip()
def norm_phone(raw):
 d=re.sub(r'\D','',raw or '')
 if len(d)==10:d='1'+d
 return '+'+d if len(d)==11 and d.startswith('1') else ''

def parse_addr(addr):
 parts=[p.strip() for p in addr.split(',')]
 street=parts[0] if parts else ''
 city=parts[1] if len(parts)>1 else ''
 stzip=parts[2] if len(parts)>2 else ''
 m=re.match(r'([A-Z]{2})\s+(\d{5}(?:-\d{4})?)',stzip)
 return street,city,(m.group(1) if m else ''),(m.group(2) if m else '')

def fetch_pages():
 out=[]
 for (state,metro),url in PAGES.items():
  try:
   doc=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':UA}),timeout=20).read().decode('utf8','replace')
  except Exception as e:
   print('WARN fetch',url,e); continue
  for li in re.findall(r'<li>(.*?)</li>',doc,re.S):
   nm=re.search(r'<span class="name">(.*?)</span>',li,re.S)
   dm=re.search(r'<span class="detail">(.*?)</span>',li,re.S)
   sm=re.search(r'<p class="summary">(.*?)</p>',li,re.S)
   wm=re.search(r'<p class="source note"><a href="([^"]+)"',li,re.S)
   if not (nm and dm and sm):
    continue
   name=strip(nm.group(1)); detail=strip(dm.group(1)); summary=strip(sm.group(1)); website=html.unescape(wm.group(1)) if wm else ''
   if 'chain' in detail.lower() or EXCLUDE_RE.search(name): continue
   adv_i=summary.find('Advertises:')
   if adv_i<0: continue
   before=summary[:adv_i].strip()
   evidence=summary[adv_i:].strip()
   # telephone is the final phone-looking token before Advertises
   phones=re.findall(r'(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}',before)
   if not phones: continue
   phone=norm_phone(phones[-1])
   addr=before[:before.rfind(phones[-1])].strip(' ·') if phones[-1] in before else before.split('·')[0].strip()
   if not addr or addr==before:
    addr=before.split('·')[0].strip()
   street,city,st,zipc=parse_addr(addr)
   if st!=state or not phone: continue
   # If the Advertises text itself is generic, keep the verified-page context
   # explicit rather than pretending a weak financing phrase is subprime evidence.
   if not re.search(r'buy here pay here|in[- ]house financing|bad credit|no credit|all credit|we are the bank|no credit check|everyone approved|\$\d+\s*down|low down',evidence,re.I):
    evidence='Listed as a verified buy here pay here dealer; '+evidence
   out.append({
    'state_target':state,'metro':metro,'name':name,'phone':phone,'street_address':street,'city':city,'state':st,'zip':zipc,
    'website':website,'contact_name':'','evidence_quote':f'SecondChanceInfo verified listing: "{evidence}" ({url}, checked July 10, 2026)',
    'detail_url':'','source_url':url,'source':'SecondChanceInfo verified public dealer directory','source_terms':'secondchance-verified-explicit-advertises',
    'blurb':evidence,'directory_status':'Verified dealer','directory_review_body':'Listings compiled from dealer websites and listing platforms; Advertises carries only explicitly advertised terms.',
    'rating':'0','review_count':'0','chain_flag':'False','financing_evidence':evidence,
    'direct_verification':'secondchance-verified-website-terms','direct_source_url':website,'phone_seen_on_scanned_site':'',
    'sc_neighborhood':detail,
   })
 return out

def quality(r):
 if r.get('direct_verification')=='direct-site-signal-found': return 4
 if r.get('direct_verification')=='secondchance-verified-website-terms': return 3
 ev=(r.get('financing_evidence') or '').lower()
 if ev.startswith('yes.'): return 3
 if ev.startswith('not confirmed'): return 2
 return 1

def main():
 rows=list(csv.DictReader(open(ROOT/'bhph-wave1-final.csv',encoding='utf-8')))
 sc=fetch_pages()
 print('secondchance independent rows',len(sc))
 by_phone={r['phone']:r for r in rows}
 by_group={(canon(r['name']),r['state']):r for r in rows}
 upgrades=0; alt_added=0; used_sc=set()
 for s in sc:
  match=by_phone.get(s['phone']) or by_group.get((canon(s['name']),s['state']))
  if not match: continue
  used_sc.add(id(s))
  # Upgrade evidence when current row is weaker, and always retain corroboration.
  match['secondary_source']='SecondChanceInfo verified listing: '+s['source_url']
  if quality(match)<3:
   match['evidence_quote']=s['evidence_quote']
   match['direct_verification']='secondchance-verified-website-terms'
   match['direct_source_url']=s['website']
   upgrades+=1
  if s['phone']!=match['phone']:
   alts=[]
   if match.get('alt_phones'):
    try: alts=json.loads(match['alt_phones'])
    except Exception: alts=[]
   if s['phone'] not in alts: alts.append(s['phone']); alt_added+=1
   match['alt_phones']=json.dumps(alts)
 # Replace weakest same-metro directory-only rows with unmatched verified rows.
 replacements=0
 for s in sc:
  if id(s) in used_sc: continue
  if (canon(s['name']),s['state']) in by_group or s['phone'] in by_phone: continue
  candidates=[r for r in rows if r['state_target']==s['state_target'] and r['metro']==s['metro'] and quality(r)==1]
  if not candidates: continue
  # Replace the lowest-reputation/weakest row; verified independent evidence wins.
  victim=min(candidates,key=lambda r:(int(r.get('review_count') or 0),r.get('name','')))
  rows.remove(victim)
  rows.append(s)
  by_phone[s['phone']]=s; by_group[(canon(s['name']),s['state'])]=s
  used_sc.add(id(s)); replacements+=1
  print('replacement',s['state_target'],s['metro'],victim['name'],'->',s['name'])
 # stable output and validation
 rows.sort(key=lambda r:(r['state_target'],r['metro'],r['city'],r['name']))
 if len(rows)!=150: raise SystemExit(f'row count changed to {len(rows)}')
 if len({r['phone'] for r in rows})!=150: raise SystemExit('duplicate phone after merge')
 fields=[]
 for r in rows:
  for k in r.keys():
   if k not in fields: fields.append(k)
 for extra in ['alt_phones','secondary_source','sc_neighborhood']:
  if extra not in fields: fields.append(extra)
 with open(ROOT/'bhph-wave1-final.csv','w',newline='',encoding='utf-8') as f:
  w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore'); w.writeheader(); w.writerows(rows)
 (ROOT/'bhph-wave1-final.json').write_text(json.dumps(rows,indent=2,ensure_ascii=False),encoding='utf-8')
 print('upgraded matches',upgrades,'alternate phones added',alt_added,'replacements',replacements)
 print('quality',collections.Counter(quality(r) for r in rows),'metros',collections.Counter((r['state_target'],r['metro']) for r in rows))

if __name__=='__main__': main()

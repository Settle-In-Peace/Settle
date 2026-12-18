#!/usr/bin/env python3
"""Collect email-first realtor prospects from public agent/team roster pages.

The collector intentionally uses public pages where the brokerage/association itself
publishes the agent's email address. It never constructs or pattern-guesses email
addresses. Cloudflare data-cfemail values are decoded using the public client-side
algorithm because the site owner placed them there specifically to publish contact.
Pages are cached and fetched gently, following the bhph-wave1 pipeline pattern.
"""
import csv
import html
import json
import re
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / 'realtor-cache'
CACHE.mkdir(exist_ok=True)
UA = 'SettleInPeace-Favestate-B2B-partner-research/1.0 (public roster curation)'
TODAY = '2026-12-18'

SOURCES = [
    dict(key='arod-orlando', state='FL', metro='orlando', city='Orlando', brokerage='AROD Partners Realty',
         url='https://www.arodpartnersrealty.com/agents', homepage='https://www.arodpartnersrealty.com/',
         parser='dom', quota=17, source_label='AROD Partners Realty public agent roster',
         exclude_email=['bestequitycapital.com','certifiedhomeloans.com']),
    dict(key='mihara-tampa', state='FL', metro='tampa', city='Tampa', brokerage='Mihara & Associates',
         url='https://miharaandassociates.com/our-agents/', homepage='https://miharaandassociates.com/',
         parser='dom', quota=8, source_label='Mihara & Associates public agent roster'),
    dict(key='jtrealty-tampa', state='FL', metro='tampa', city='Tampa Bay', brokerage='JT Realty & Associates',
         url='https://jtrealtyandassociates.com/', homepage='https://jtrealtyandassociates.com/',
         parser='dom', quota=9, source_label='JT Realty & Associates public team roster'),
    dict(key='crossview-jax', state='FL', metro='jacksonville', city='Jacksonville', brokerage='CrossView Realty',
         url='https://www.crossviewrealty.com/team-page', homepage='https://www.crossviewrealty.com/',
         parser='dom', quota=16, source_label='CrossView Realty public team roster'),
    dict(key='modrealty-houston', state='TX', metro='houston', city='Houston', brokerage='Mod Realty',
         url='https://search.modrealtytx.com/idx/roster', homepage='https://search.modrealtytx.com/',
         parser='dom', quota=18, source_label='Mod Realty public IDX agent roster'),
    dict(key='pax-dallas', state='TX', metro='dallas', city='Dallas/Fort Worth', brokerage='Pax Realty',
         url='https://paxrealtytx.com/agents', homepage='https://paxrealtytx.com/',
         parser='dom', quota=8, source_label='Pax Realty public agent roster'),
    dict(key='mckinnon-dallas', state='TX', metro='dallas', city='Dallas/Southlake', brokerage='McKinnon Real Estate',
         url='https://dfwbestrealtors.com/meet-our-agents/', homepage='https://dfwbestrealtors.com/',
         parser='dom', quota=6, source_label='McKinnon Real Estate public agent roster'),
    dict(key='agency-sanantonio', state='TX', metro='san-antonio', city='San Antonio', brokerage='The Agency San Antonio',
         url='https://theagencyresa.com/', homepage='https://theagencyresa.com/',
         parser='dom', quota=11, source_label='The Agency San Antonio public team roster',
         exclude_email=['theagecyre.com']),  # obvious typo in the site's own published address; excluded rather than corrected
    dict(key='proper-sanantonio', state='TX', metro='san-antonio', city='San Antonio', brokerage='Proper Realty',
         url='https://properrealtysa.com/our-team', homepage='https://properrealtysa.com/',
         parser='proper', quota=7, source_label='Proper Realty public team page'),
    dict(key='redbarn-atlanta', state='GA', metro='atlanta', city='Metro Atlanta/Woodstock', brokerage='Red Barn Realty',
         url='https://redbarnhomes.com/realty/', homepage='https://redbarnhomes.com/',
         parser='dom', quota=25, source_label='Red Barn Realty public agent roster'),
    dict(key='rivoli-macon', state='GA', metro='macon', city='Macon', brokerage='Rivoli Realty',
         url='https://rivolirealty.com/our-agents/', homepage='https://rivolirealty.com/',
         parser='dom', quota=15, source_label='Rivoli Realty public agent roster',
         exclude_email=['rivolirelty.com']),  # obvious typo in site's own published address; excluded rather than corrected
    dict(key='ebr-savannah', state='GA', metro='savannah', city='Savannah', brokerage="Exclusive Buyer's Realty Savannah",
         url='https://www.ebrsavannah.com/team', homepage='https://www.ebrsavannah.com/',
         parser='ebr', quota=4, source_label="Exclusive Buyer's Realty Savannah public buyer-agent roster"),
    dict(key='hmg-savannah', state='GA', metro='savannah', city='Savannah', brokerage='Heather Murphy Real Estate Group',
         url='https://www.hmgsavannah.com/team', homepage='https://www.hmgsavannah.com/',
         parser='dom', quota=3, source_label='Heather Murphy Real Estate Group public team roster',
         include_names=['Brandy Jenkins','Jahziel Soto','Taylor Love']),
    dict(key='danielravenel-savannah', state='GA', metro='savannah', city='Savannah', brokerage='Daniel Ravenel Sotheby’s International Realty',
         url='https://www.danielravenelsir.com/savannah/agents/', homepage='https://www.danielravenelsir.com/',
         parser='dom', quota=3, source_label='Daniel Ravenel public Savannah agent roster',
         include_names=['Helen Johnson','Evan Hanson','Therese McMillan']),
]

# ---------- fetching ----------
def cache_name(url: str) -> Path:
    return CACHE / (re.sub(r'[^A-Za-z0-9]+', '_', url).strip('_')[:150] + '.html')

def fetch(url: str, refresh=False) -> str:
    path = cache_name(url)
    if path.exists() and not refresh:
        return path.read_text(encoding='utf-8', errors='replace')
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=28) as res:
        data = res.read().decode('utf-8', errors='replace')
    path.write_text(data, encoding='utf-8')
    time.sleep(0.2)
    return data

# ---------- tiny DOM sufficient for roster-card extraction ----------
VOID={'br','img','input','meta','link','hr','base','area','col','embed','source','track','wbr'}
class Node:
    def __init__(self, tag, attrs, parent=None):
        self.tag=tag; self.attrs=dict(attrs or []); self.parent=parent; self.children=[]
    def iter(self):
        yield self
        for c in self.children:
            if isinstance(c,Node): yield from c.iter()
    def text_nodes(self):
        out=[]
        def rec(n):
            for c in n.children:
                if isinstance(c,str): out.append(c)
                elif c.tag not in ('script','style','noscript'): rec(c)
        rec(self); return out
    def text(self):
        parts=[]
        for x in self.text_nodes():
            x=re.sub(r'\s+',' ',html.unescape(x)).strip()
            if x: parts.append(x)
        return parts

class Parser(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=True); self.root=Node('root',[]); self.cur=self.root
    def handle_starttag(self,tag,attrs):
        n=Node(tag,attrs,self.cur); self.cur.children.append(n)
        if tag not in VOID: self.cur=n
    def handle_startendtag(self,tag,attrs): self.cur.children.append(Node(tag,attrs,self.cur))
    def handle_endtag(self,tag):
        n=self.cur
        while n.parent and n.tag!=tag: n=n.parent
        if n.parent: self.cur=n.parent
    def handle_data(self,data): self.cur.children.append(data)

def cfdecode(h):
    try:
        key=int(h[:2],16)
        return ''.join(chr(int(h[i:i+2],16)^key) for i in range(2,len(h),2))
    except Exception:
        return ''

def emailclean(x, lowercase=True):
    x=html.unescape(x or '').strip().strip('.,;<>').lstrip('%20')
    x=re.sub(r'^mailto:','',x,flags=re.I).split('?')[0]
    if not re.fullmatch(r'[A-Za-z0-9._%+\'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',x): return ''
    return x.lower() if lowercase else x

def phoneclean(x):
    ds=re.sub(r'\D','',x or '')
    if len(ds)==10: ds='1'+ds
    if len(ds)==11 and ds.startswith('1'): return '+'+ds
    return ''

def contact_nodes(root):
    out=[]
    for n in root.iter():
        em=''; method=''
        href=n.attrs.get('href','')
        if href.lower().startswith('mailto:'):
            em=emailclean(href); method='mailto-published'
        if not em and n.attrs.get('data-cfemail'):
            em=emailclean(cfdecode(n.attrs['data-cfemail'])); method='cf-obfuscated-published'
        if not em and 'email-protection#' in href:
            em=emailclean(cfdecode(href.split('email-protection#',1)[1].split('&')[0])); method='cf-obfuscated-published'
        if em and not any(b in em for b in ['sentry.','example.com','user@domain','domain.com']):
            out.append((n,em,method))
    return out

def is_person_name(s):
    s=re.sub(r'\s+',' ',s or '').strip(' -–—|')
    if not (2<=len(s)<=58) or '@' in s or re.search(r'\d',s): return False
    low=s.lower()
    bad=['our agents','meet our','agent directory','contact us','real estate','realtor®','realtor','broker/owner','owner &','phone:','email:','view profile','learn more','read bio','license #','no items found','the team','team at','office information','agents information','popular pages','new office search','new agents search','what is your mortgage','get in touch','skip to main content','areas we cover','we represent people']
    if any(x in low for x in bad): return False
    words=re.findall(r"[A-Za-z'’.-]+",s)
    return 2<=len(words)<=5

def pick_name(card):
    for n in card.iter():
        if n.attrs.get('itemprop')=='name':
            for x in n.text():
                if is_person_name(x): return re.sub(r'\s+',' ',x).strip()
    heads=[]
    for n in card.iter():
        if n.tag in ('h1','h2','h3','h4','h5','h6'):
            tx=' '.join(n.text()).strip()
            if is_person_name(tx): heads.append(re.sub(r'\s+',' ',tx).strip())
    if heads: return heads[0]
    for n in card.iter():
        cl=(n.attrs.get('class','') or '').lower()
        if re.search(r'\b(name|title|headline)\b',cl):
            tx=' '.join(n.text()).strip()
            if is_person_name(tx): return re.sub(r'\s+',' ',tx).strip()
    for x in card.text()[:10]:
        if is_person_name(x): return re.sub(r'\s+',' ',x).strip()
    return ''

def smart_name(s):
    s=re.sub(r'\s+',' ',s or '').strip()
    if s.upper()==s or s.lower()==s:
        parts=[]
        for w in s.lower().split(' '):
            pieces=[]
            for p in w.split('-'):
                pieces.append(p[:1].upper()+p[1:] if p else p)
            parts.append('-'.join(pieces))
        s=' '.join(parts)
    return s

def phones_from_card(card):
    lines=card.text(); tx=' '.join(lines); out=[]
    # Prefer explicitly mobile/cell/direct labels when visible.
    for i,line in enumerate(lines):
        if re.search(r'\b(cell|mobile|direct)\b|^M\s*:',line,re.I):
            window=' '.join(lines[i:i+2])
            m=re.search(r'(?:\+?1[\s.\-]*)?(?:\(?\d{3}\)?[\s.\-]*)\d{3}[\s.\-]*\d{4}',window)
            if m:
                ph=phoneclean(m.group(0))
                if ph and ph not in out: out.append(ph)
    for n in card.iter():
        hr=n.attrs.get('href','')
        if hr.lower().startswith('tel:'):
            ph=phoneclean(hr[4:])
            if ph and ph not in out: out.append(ph)
    for m in re.finditer(r'(?:\+?1[\s.\-]*)?(?:\(?\d{3}\)?[\s.\-]*)\d{3}[\s.\-]*\d{4}',tx):
        ph=phoneclean(m.group(0))
        if ph and ph not in out: out.append(ph)
    return out

def extract_dom(raw):
    p=Parser(); p.feed(raw); root=p.root
    cs=contact_nodes(root)
    # Bottom-up email sets, used to stop ascending at the boundary of a person card.
    def agg(n):
        own=set()
        href=n.attrs.get('href','')
        if href.lower().startswith('mailto:'):
            e=emailclean(href)
            if e: own.add(e)
        if n.attrs.get('data-cfemail'):
            e=emailclean(cfdecode(n.attrs['data-cfemail']))
            if e: own.add(e)
        href=n.attrs.get('href','')
        if 'email-protection#' in href:
            e=emailclean(cfdecode(href.split('email-protection#',1)[1].split('&')[0]))
            if e: own.add(e)
        for c in n.children:
            if isinstance(c,Node): own.update(agg(c))
        n.emails=own; return own
    agg(root)
    rows=[]; seen=set()
    for a,em,method in cs:
        cur=a.parent; card=a.parent or a
        while cur:
            if len(getattr(cur,'emails',set()))>1: break
            card=cur; cur=cur.parent
        lines=card.text(); name=smart_name(pick_name(card))
        tx=' '.join(lines)
        key=(name.lower(),em)
        if key in seen: continue
        seen.add(key)
        lic=''
        lm=re.search(r'(?:License(?:ing)?\s*(?:Number)?\s*#?:?\s*|DRE\s*#\s*)(\d{5,})',tx,re.I)
        if lm: lic=lm.group(1)
        rows.append(dict(name=name,email=em,phones=phones_from_card(card),card_text=' | '.join(lines)[:900],license_number=lic,email_method=method))
    return rows

def strip_lines(raw):
    raw=re.sub(r'<script\b.*?</script>',' ',raw,flags=re.S|re.I)
    raw=re.sub(r'<style\b.*?</style>',' ',raw,flags=re.S|re.I)
    raw=html.unescape(raw)
    raw=re.sub(r'<[^>]+>','\n',raw)
    return [x for x in (re.sub(r'\s+',' ',z).strip() for z in raw.splitlines()) if x]

def extract_futurehome(raw):
    rows=[]
    for tr in re.findall(r'<tr>(.*?)</tr>',raw,re.S|re.I):
        def cell(cls):
            m=re.search(r'<td class="'+cls+r'"[^>]*>(.*?)</td>',tr,re.S|re.I)
            return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',m.group(1)))).strip() if m else ''
        first,last=cell('first-name'),cell('last-name')
        cf=re.search(r'data-cfemail="([0-9a-fA-F]+)"',tr)
        em=emailclean(cfdecode(cf.group(1))) if cf else ''
        ph=phoneclean(cell('aim'))
        if first and last and em:
            rows.append(dict(name=smart_name(first+' '+last),email=em,phones=[ph] if ph else [],card_text=f'{first} {last} | public roster table | phone {cell("aim")} | market {cell("yim")}',license_number='',email_method='cf-obfuscated-published',market=cell('yim')))
    return rows

def extract_proper(raw):
    lines=strip_lines(raw); rows=[]
    for i,line in enumerate(lines):
        if not line.startswith('E: '): continue
        em=emailclean(line[3:])
        ph=phoneclean(lines[i-1].replace('P:','')) if i>=1 and lines[i-1].startswith('P:') else ''
        role=lines[i-2] if i>=2 else ''
        name=lines[i-3] if i>=3 else ''
        if name and em and re.search(r'realtor|broker',role,re.I):
            rows.append(dict(name=smart_name(name),email=em,phones=[ph] if ph else [],card_text=f'{name} | {role} | {lines[i-1]} | {line}',license_number='',email_method='visible-published'))
    return rows

def extract_ebr(raw, cfg):
    # Roster publishes each agent email. Individual profile pages publish direct phone;
    # use the profile URL as the row citation because it is the most specific public page.
    cards=extract_dom(raw)
    rows=[]
    slugmap={}
    for m in re.finditer(r'<h3><a href="(/team/[^"]+)">(.*?)</a></h3>',raw,re.S):
        slugmap[re.sub(r'<[^>]+>','',m.group(2)).strip().lower()]=urllib.parse.urljoin(cfg['url'],m.group(1))
    for r in cards:
        if r['name'].lower() not in slugmap: continue
        profile=slugmap[r['name'].lower()]
        try:
            praw=fetch(profile)
        except Exception:
            praw=''
        phones=[]
        if praw:
            txt=' '.join(strip_lines(praw))
            allph=[]
            for m in re.finditer(r'(?:\+?1[\s.\-]*)?(?:\(?\d{3}\)?[\s.\-]*)\d{3}[\s.\-]*\d{4}',txt):
                ph=phoneclean(m.group(0))
                if ph and ph not in allph: allph.append(ph)
            # In profile markup the office number appears in header/footer first; the
            # non-office number in the middle is the agent-direct number. Verified manually.
            phones=[p for p in allph if p!='+19124542317'][:1] or allph[:1]
        r['phones']=phones
        r['profile_url']=profile
        rows.append(r)
    return rows

def role_ok(r):
    txt=(r.get('card_text') or '').lower()
    first=' | '.join((r.get('card_text') or '').split('|')[:4]).lower()
    if any(x in first for x in ['executive assistant','videographer','business manager','administrator','marketing account manager']): return False
    return bool(re.search(r'realtor|real estate agent|real estate professional|broker|agent|managing partner|owner',first))

def generic_contact_bad(r):
    em=r['email'].lower(); nm=r['name'].lower()
    if not is_person_name(r['name']): return True
    if em in nm or '@' in r['name']: return True
    if any(x in em.split('@')[0] for x in ['info','admin','marketing','clientcare','closing']) and not re.search(r'realtor|broker|agent',r.get('card_text','').lower()): return True
    return False

def collect():
    candidates=[]; selected=[]; source_stats={}
    for cfg in SOURCES:
        try: raw=fetch(cfg['url'])
        except Exception as e:
            print('WARN source fetch failed',cfg['key'],e); source_stats[cfg['key']]={'error':str(e)}; continue
        if cfg['parser']=='futurehome': rows=extract_futurehome(raw)
        elif cfg['parser']=='proper': rows=extract_proper(raw)
        elif cfg['parser']=='ebr': rows=extract_ebr(raw,cfg)
        else: rows=extract_dom(raw)
        usable=[]; local_seen=set()
        for r in rows:
            if not r.get('name') or not r.get('email'): continue
            if cfg.get('include_names') and r['name'] not in cfg['include_names']: continue
            if any(x in r['email'].lower() for x in cfg.get('exclude_email',[])): continue
            if cfg['parser'] in ('dom','ebr') and (generic_contact_bad(r) or not role_ok(r)): continue
            if r['name'].lower() in ('temp account',): continue
            # CRM leads.phone is NOT NULL in the deployed schema (entity edits are out of scope),
            # so this wave selects only rows that also publish a phone path.
            if not (r.get('phones') or [''])[0]: continue
            key=r['email'].lower()
            if key in local_seen: continue
            local_seen.add(key)
            phone=(r.get('phones') or [''])[0]
            phone_type='direct-or-mobile-published' if phone else 'not-published'
            if cfg['key']=='ebr-savannah': phone_type='direct-phone-on-profile'
            # Some generic roster cards expose office first and mobile second; use a less-shared alternate when present.
            if len(r.get('phones') or [])>1 and cfg['key'] in ('janebyrd','dummy'):
                phone=r['phones'][1]
            lic=r.get('license_number','')
            fit=[]
            tx=(r.get('card_text') or '').lower()
            if 'buyer specialist' in tx or 'buyer' in tx: fit.append('buyer-representation')
            if 'first-time' in tx or 'first time' in tx: fit.append('first-time-buyer-language')
            if cfg['key']=='ebr-savannah': fit.extend(['exclusive-buyer-agent','first-time-buyer-language-on-brokerage-page'])
            out={
                'state_target':cfg['state'],'metro':cfg['metro'],'city':cfg['city'],'state':cfg['state'],
                'name':r['name'],'brokerage':cfg['brokerage'],'email':r['email'],'phone':phone,
                'phone_type':phone_type,'license_number':lic,'role_evidence':(r.get('card_text') or '')[:280],
                'email_quality':'verified-published-email','email_method':r.get('email_method') or cfg['parser'],
                'source':cfg['source_label'],'source_url':r.get('profile_url') or cfg['url'],'brokerage_website':cfg['homepage'],
                'target_fit':';'.join(fit) or 'residential buyer/seller agent publicly listed on roster',
                'extracted_at':TODAY,
            }
            usable.append(out); candidates.append(out)
        # Prefer rows with direct-looking phones, then preserve roster order.
        usable.sort(key=lambda x: (0 if x['phone'] else 1))
        chosen=[]; emails=set(); phones=set()
        for r in usable:
            # Strict wave quality: unique email and unique phone where a phone exists.
            if r['email'].lower() in emails: continue
            if r['phone'] and r['phone'] in phones: continue
            chosen.append(r); emails.add(r['email'].lower())
            if r['phone']: phones.add(r['phone'])
            if len(chosen)>=cfg['quota']: break
        source_stats[cfg['key']]={'extracted':len(rows),'usable':len(usable),'selected':len(chosen),'quota':cfg['quota']}
        print(cfg['key'],source_stats[cfg['key']])
        selected.extend(chosen)
    # Global dedupe: email always; phone also unique across the wave because direct phones are available.
    final=[]; emails=set(); phones=set(); exclusions=[]
    for r in selected:
        reason=''
        if r['email'].lower() in emails: reason='duplicate email'
        elif r['phone'] and r['phone'] in phones: reason='duplicate phone'
        if reason:
            rr=dict(r); rr['exclusion_reason']=reason; exclusions.append(rr); continue
        final.append(r); emails.add(r['email'].lower())
        if r['phone']: phones.add(r['phone'])
    return candidates,final,exclusions,source_stats

def write_outputs(candidates,selected,exclusions,stats):
    fields=['state_target','metro','name','brokerage','email','phone','phone_type','license_number','city','state','target_fit','email_quality','email_method','role_evidence','source','source_url','brokerage_website','extracted_at']
    for path,rows in [('realtor-wave1-candidates.csv',candidates),('realtor-wave1-selected.csv',selected)]:
        with open(ROOT/path,'w',newline='',encoding='utf-8') as f:
            w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore'); w.writeheader(); w.writerows(rows)
    (ROOT/'realtor-wave1-selected.json').write_text(json.dumps(selected,indent=2,ensure_ascii=False),encoding='utf-8')
    if exclusions:
        with open(ROOT/'realtor-wave1-exclusions.csv','w',newline='',encoding='utf-8') as f:
            w=csv.DictWriter(f,fieldnames=fields+['exclusion_reason'],extrasaction='ignore'); w.writeheader(); w.writerows(exclusions)
    (ROOT/'realtor-wave1-collection-stats.json').write_text(json.dumps(stats,indent=2),encoding='utf-8')

def main():
    candidates,selected,exclusions,stats=collect()
    write_outputs(candidates,selected,exclusions,stats)
    print('candidates',len(candidates),'selected',len(selected),'excluded',len(exclusions))
    print('selected by state',{s:sum(1 for r in selected if r['state_target']==s) for s in ('FL','TX','GA')})
    print('with email',sum(1 for r in selected if r['email']),'with phone',sum(1 for r in selected if r['phone']))

if __name__=='__main__': main()

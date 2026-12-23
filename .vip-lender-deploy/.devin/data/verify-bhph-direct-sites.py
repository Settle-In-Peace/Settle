#!/usr/bin/env python3
"""Upgrade low-confidence directory-evidence rows with direct dealer-site excerpts.

Conservative scope: at most robots.txt + homepage + two financing/credit pages per
dealer domain, only for rows whose BHPH Finder detail page could not verify the
dealer website. Domains are distinct; concurrency is capped at 3. Failures simply
leave the original public-directory evidence intact and are recorded honestly.
"""
import csv
import html
import json
import re
import time
import urllib.parse
import urllib.request
import urllib.robotparser
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path

ROOT=Path(__file__).resolve().parent
CACHE=ROOT/'dealer-site-cache'; CACHE.mkdir(exist_ok=True)
UA='SettleInPeace-B2B-partner-research/1.0 (+https://settleinpeace.com; single-pass contact verification)'
TODAY='2026-12-18'
SIGNALS=[
 r'buy\s+here\s+pay\s+here', r'in[- ]house\s+financing', r'bad\s+credit\s*(ok|okay|approved|welcome|no problem)?',
 r'no\s+credit\s*(check|needed|required|ok|okay|problem)?', r'everyone\s+(is\s+)?approved',
 r'all\s+credit\s*(types|situations|scores|welcome|accepted|approved)?', r'we\s+are\s+the\s+bank',
 r'guaranteed\s+approval', r'your\s+job\s+is\s+your\s+credit', r'low\s+down\s+payments?'
]
SIGNAL_RE=re.compile('|'.join('(?:%s)'%x for x in SIGNALS),re.I)
FIN_LINK_RE=re.compile(r'financ|credit|bhph|buy[- ]here|approval|apply|payment|inventory',re.I)
SKIP_HOSTS=('autotrader.com','cars.com','carfax.com','facebook.com','yelp.com','google.com','dealer.com')

class TextLinks(HTMLParser):
    def __init__(self):
        super().__init__(); self.parts=[]; self.links=[]; self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','noscript','svg'): self.skip+=1
        if tag=='a':
            d=dict(attrs); href=d.get('href')
            if href: self.links.append(href)
    def handle_endtag(self,tag):
        if tag in ('script','style','noscript','svg') and self.skip: self.skip-=1
    def handle_data(self,data):
        if not self.skip: self.parts.append(data)

def cache_path(url):
    return CACHE/(re.sub(r'[^A-Za-z0-9]+','_',url).strip('_')[:180]+'.html')

def fetch(url, binary_limit=500000):
    p=cache_path(url)
    if p.exists(): return p.read_text(encoding='utf-8',errors='replace')
    req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept':'text/html,application/xhtml+xml'})
    with urllib.request.urlopen(req,timeout=12) as res:
        ctype=res.headers.get('content-type','')
        raw=res.read(binary_limit)
    if b'<html' not in raw[:2000].lower() and 'text/html' not in ctype:
        raise ValueError('non-html response')
    txt=raw.decode('utf-8','replace')
    p.write_text(txt,encoding='utf-8')
    time.sleep(0.12)
    return txt

def robots_allowed(url):
    parts=urllib.parse.urlsplit(url)
    robots_url=f'{parts.scheme}://{parts.netloc}/robots.txt'
    try:
        req=urllib.request.Request(robots_url,headers={'User-Agent':UA})
        with urllib.request.urlopen(req,timeout=8) as res:
            body=res.read(100000).decode('utf-8','replace')
        rp=urllib.robotparser.RobotFileParser(); rp.parse(body.splitlines())
        return rp.can_fetch('*',url)
    except urllib.error.HTTPError as e:
        return e.code in (401,403,404)  # no usable robots file; ordinary public page access only
    except Exception:
        return False

def visible_text_and_links(doc):
    parser=TextLinks()
    try: parser.feed(doc)
    except Exception: pass
    meta=[]
    for m in re.finditer(r'<meta[^>]+(?:name|property)=["\'](?:description|og:description)["\'][^>]+content=["\']([^"\']+)',doc,re.I): meta.append(m.group(1))
    for m in re.finditer(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:name|property)=["\'](?:description|og:description)["\']',doc,re.I): meta.append(m.group(1))
    title=re.search(r'<title[^>]*>(.*?)</title>',doc,re.S|re.I)
    if title: meta.append(re.sub('<[^>]+>',' ',title.group(1)))
    text=' '.join(meta+parser.parts)
    text=html.unescape(re.sub(r'\s+',' ',text)).strip()
    return text,parser.links

def excerpt(text):
    m=SIGNAL_RE.search(text)
    if not m: return ''
    start=max(0,m.start()-55); end=min(len(text),m.end()+95)
    # widen to sentence-ish boundaries without risking overlong quotes
    if start>0:
        prior=max(text.rfind('. ',0,m.start()),text.rfind('! ',0,m.start()),text.rfind('? ',0,m.start()))
        if prior>=start-20: start=prior+2
    snippet=re.sub(r'\s+',' ',text[start:end]).strip(' -–—|')
    if len(snippet)>210: snippet=snippet[:207].rstrip()+'...'
    return snippet

def scan_one(row):
    if not row.get('evidence_quote','').endswith(']') and not (row.get('financing_evidence','').lower().startswith('unknown')):
        return row  # already direct/verified enough
    website=row.get('website','').strip()
    if not website: row['direct_verification']='no website in directory'; return row
    url=website if website.startswith('http') else 'https://'+website
    host=urllib.parse.urlsplit(url).netloc.lower().replace('www.','')
    if any(x in host for x in SKIP_HOSTS):
        row['direct_verification']='skipped marketplace/franchise-platform URL'; return row
    try:
        if not robots_allowed(url):
            row['direct_verification']='skipped: robots unavailable/disallow'; return row
        doc=fetch(url)
        text,links=visible_text_and_links(doc)
        quote=excerpt(text)
        pages=[url]
        if not quote:
            same=[]
            for href in links:
                full=urllib.parse.urljoin(url,href)
                p=urllib.parse.urlsplit(full)
                if p.scheme not in ('http','https') or p.netloc.lower().replace('www.','')!=host: continue
                if not FIN_LINK_RE.search(full): continue
                clean=urllib.parse.urlunsplit((p.scheme,p.netloc,p.path,padx if False else p.query,''))
                if clean not in same: same.append(clean)
            for link in same[:2]:
                try:
                    d2=fetch(link); t2,_=visible_text_and_links(d2); quote=excerpt(t2); pages.append(link)
                    if quote: break
                except Exception: pass
        if quote:
            row['evidence_quote']=f'Direct dealer website excerpt: "{quote}" ({host}, accessed {TODAY})'
            row['direct_verification']='direct-site-signal-found'
            row['direct_source_url']=pages[-1]
            digits=re.sub(r'\D','',row.get('phone',''))[-10:]
            row['phone_seen_on_scanned_site']='yes' if digits and digits in re.sub(r'\D','',text) else 'no'
        else:
            row['direct_verification']='no subprime phrase found in limited scan'
    except Exception as e:
        row['direct_verification']='scan failed: '+str(e)[:100]
    return row

def main():
    rows=list(csv.DictReader(open(ROOT/'bhph-wave1-final.csv',encoding='utf-8')))
    for r in rows:
        r.setdefault('direct_verification','already-strong-directory-website-evidence')
        r.setdefault('direct_source_url','')
        r.setdefault('phone_seen_on_scanned_site','')
    targets=[r for r in rows if r.get('financing_evidence','').lower().startswith('unknown')]
    print('direct scan targets',len(targets))
    byid={id(r):r for r in targets}
    with ThreadPoolExecutor(max_workers=3) as ex:
        futs={ex.submit(scan_one,r):r for r in targets}
        done=0
        for fut in as_completed(futs):
            scan_one_result=fut.result(); done+=1
            if done%10==0: print('scanned',done,'of',len(targets))
    fields=list(rows[0].keys())
    for extra in ['direct_verification','direct_source_url','phone_seen_on_scanned_site']:
        if extra not in fields: fields.append(extra)
    with open(ROOT/'bhph-wave1-final.csv','w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore'); w.writeheader(); w.writerows(rows)
    (ROOT/'bhph-wave1-final.json').write_text(json.dumps(rows,indent=2,ensure_ascii=False),encoding='utf-8')
    import collections
    print('verification',collections.Counter(r.get('direct_verification','') for r in rows))

if __name__=='__main__': main()

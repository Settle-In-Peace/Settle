#!/usr/bin/env python3
"""Curate the raw BHPH Finder candidates into distinct independent dealer groups.

The raw directory pages are metro-scoped, sometimes include multi-rooftop groups
and state-border spillover. This pass enforces the approved first-wave shape:
real independent/BHPH prospects in FL/TX/GA, one CRM contact per dealer group,
no franchise rooftops or obvious national/large-chain stores.
"""
import csv
import json
import re
import collections
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TARGETS = {
    'FL': {'quota': 50, 'city_caps': {'orlando': 18, 'tampa': 17, 'jacksonville': 15}},
    'TX': {'quota': 50, 'city_caps': {'houston': 17, 'dallas': 17, 'san-antonio': 16}},
    'GA': {'quota': 50, 'city_caps': {'atlanta': 24, 'columbus': 9, 'macon': 7, 'savannah': 7, 'warner-robins': 3}},
}
SUBPRIME_RE = re.compile(r'buy here pay here|in[- ]house financing|bad credit|no credit|all credit|credit situations|no credit check|\$\d+\s*down|low down payment', re.I)
# Franchise stores and national/large-chain groups are outside the first-wave
# motion. This list intentionally errs on the side of exclusion because the raw
# pool is larger than the 150-row target.
EXCLUDE_RE = re.compile('|'.join([
    r'\bdrivetime\b', r'\bbyrider\b', r'\bjd byrider\b', r'\bcar-?mart\b', r'\bcarhop\b',
    r'\bcarmax\b', r'\bcarvana\b', r'\bechopark\b', r'\bautonation\b', r'\benterprise\b', r'\bhertz\b',
    r'\bokcarz\b', r'\bflorida fine cars\b', r'\bpars car sales\b', r'\bgrainger\b',
    r'\bgroup\s*1\b', r'\balm\s+(cdjr|mazda|hyundai|kia|toyota|nissan)\b',
    r'\bsouthern motors (acura|honda)\b', r'\bus\.?\s*auto sales\b', r'\bdrive\s+casa\b',
    r'\bchacon autos\b', r'\bgil\'s auto sales\b', r'\bauto liquidators plus\b',
    r'\bchevrolet\b', r'\bchevy\b', r'\bford\b', r'\btoyota\b', r'\bnissan\b', r'\bhonda\b',
    r'\bhyundai\b', r'\bkia\b', r'\bmazda\b', r'\bjeep\b', r'\bdodge\b', r'\bchrysler\b', r'\bcdjr\b',
    r'\bram\b', r'\bgmc\b', r'\bbuick\b', r'\bsubaru\b', r'\bvolkswagen\b', r'\bmercedes\b', r'\bbmw\b',
]), re.I)
LEGAL_WORDS = {'inc','llc','corp','corporation','co','company','ltd','llp','usa'}


def canon(name):
    x = name.lower().replace('&', ' and ')
    x = re.sub(r'\s+-\s+(dallas|garland|mesquite|harry hines|orlando|tampa|jacksonville|houston|san antonio|atlanta|macon|savannah|columbus).*$', '', x)
    x = re.sub(r'\b(buy here pay here|used cars?|pre-?owned cars?|preowned cars?)\b', ' ', x)
    x = re.sub(r'[^a-z0-9 ]', ' ', x)
    words = [w for w in x.split() if w not in LEGAL_WORDS]
    return ''.join(words)


PLATFORM_HOSTS = {'autotrader.com','cars.com','carfax.com','facebook.com','instagram.com','google.com','dealer.com','carsforsale.com','bhphnearme.org'}

def website_group(url):
    if not url:
        return ''
    host = urllib.parse.urlsplit(url if '://' in url else 'https://' + url).netloc.lower().replace('www.', '')
    if not host or host in PLATFORM_HOSTS or any(host.endswith('.' + p) for p in PLATFORM_HOSTS):
        return ''
    return host


def evidence_rank(r):
    ev = (r.get('financing_evidence') or '').lower()
    if ev.startswith('yes.'):
        return 3  # dealer website explicitly read + confirmed in-house/BHPH
    if ev.startswith('not confirmed'):
        return 2  # dealer website explicitly read + subprime term, but BHPH not confirmed
    if ev.startswith('unknown'):
        return 0  # only directory/search-positioning evidence
    return 1


def eligible(r):
    if r.get('state') != r.get('state_target'):
        return False, 'outside target state'
    if not re.fullmatch(r'\+1\d{10}', r.get('phone','')):
        return False, 'bad phone'
    if EXCLUDE_RE.search(r.get('name','')):
        return False, 'franchise/chain exclusion'
    if r.get('chain_flag') == 'True':
        return False, 'directory chain flag'
    ev = (r.get('evidence_quote') or r.get('financing_evidence') or r.get('blurb') or '')
    if not SUBPRIME_RE.search(ev):
        return False, 'no explicit subprime evidence'
    return True, ''


def choose(rows):
    out=[]; exclusions=[]
    for state,cfg in TARGETS.items():
        pool=[]; seen_groups=set(); seen_phones=set(); seen_domains=set()
        candidates=[r for r in rows if r.get('state_target')==state]
        # strongest evidence first; reputation is only a tiebreaker, never a substitute
        candidates.sort(key=lambda r:(evidence_rank(r), int(r.get('review_count') or 0), float(r.get('rating') or 0)), reverse=True)
        for r in candidates:
            ok,why=eligible(r)
            if not ok:
                exclusions.append((state,r.get('name'),why))
                continue
            group=(canon(r['name']),r.get('state'))
            domain = website_group(r.get('website',''))
            if not group[0] or group in seen_groups or r['phone'] in seen_phones or (domain and domain in seen_domains):
                exclusions.append((state,r.get('name'),'duplicate dealer group/phone/website'))
                continue
            seen_groups.add(group)
            seen_phones.add(r['phone'])
            if domain: seen_domains.add(domain)
            pool.append(r)
        chosen=[]; counts=collections.Counter(); used=set()
        for r in pool:
            group=(canon(r['name']),r.get('state'))
            metro=r['metro']
            if counts[metro] >= cfg['city_caps'].get(metro,999):
                continue
            chosen.append(r); used.add(id(r)); counts[metro]+=1
            if len(chosen)>=cfg['quota']: break
        if len(chosen)<cfg['quota']:
            for r in pool:
                if id(r) in used: continue
                chosen.append(r); counts[r['metro']]+=1
                if len(chosen)>=cfg['quota']: break
        out.extend(chosen)
        print(state,'chosen',len(chosen),'pool',len(pool),'by_metro',dict(counts),'evidence_ranks',collections.Counter(evidence_rank(r) for r in chosen))
    return out,exclusions


def main():
    rows=list(csv.DictReader(open(ROOT/'bhph-wave1-candidates.csv',encoding='utf-8')))
    # Recompute smart evidence quotes in case collector logic changed.
    for r in rows:
        ev=r.get('financing_evidence') or ''
        if ev.lower().startswith('unknown') and SUBPRIME_RE.search(r.get('blurb','')):
            ev=(r.get('blurb') or '') + ' [BHPH Finder listing description; dealer website not independently readable by directory]'
        if not ev:
            ev=r.get('blurb') or r.get('directory_review_body') or ''
        r['evidence_quote']=ev
    chosen,exclusions=choose(rows)
    fields=list(rows[0].keys()) if rows else []
    if 'evidence_quote' not in fields: fields.append('evidence_quote')
    with open(ROOT/'bhph-wave1-final.csv','w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore'); w.writeheader(); w.writerows(chosen)
    (ROOT/'bhph-wave1-final.json').write_text(json.dumps(chosen,indent=2,ensure_ascii=False),encoding='utf-8')
    with open(ROOT/'bhph-wave1-exclusions.csv','w',newline='',encoding='utf-8') as f:
        w=csv.writer(f); w.writerow(['state','name','reason']); w.writerows(exclusions)
    print('final rows',len(chosen),'unique_phones',len({r['phone'] for r in chosen}),'unique_groups',len({(canon(r['name']),r['state']) for r in chosen}))

if __name__=='__main__': main()

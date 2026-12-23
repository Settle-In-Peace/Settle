#!/usr/bin/env python3
"""Collect first-wave BHPH dealer prospects from public, robots-allowed directory pages.

Primary source: BHPH Finder city/term pages. robots.txt explicitly allows crawlers
for these public detail pages; the collector is deliberately low-volume, cached,
and single-pass. It does not submit forms or touch disallowed /search//near//lead
paths. Detail-page evidence is the directory's statement of what the dealer's own
website advertised, with a last-checked date when present.
"""
import csv
import html
import json
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / 'bhph-cache'
CACHE.mkdir(exist_ok=True)
UA = 'SettleInPeace-B2B-partner-research/1.0 (manual-quality public directory curation)'
BASE = 'https://bhphfinder.com'

TARGETS = {
    'FL': {
        'cities': ['orlando', 'tampa', 'jacksonville'],
        'state_slug': 'florida',
        'quota': 50,
        'city_caps': {'orlando': 18, 'tampa': 17, 'jacksonville': 15},
    },
    'TX': {
        'cities': ['houston', 'dallas', 'san-antonio'],
        'state_slug': 'texas',
        'quota': 50,
        'city_caps': {'houston': 17, 'dallas': 17, 'san-antonio': 16},
    },
    'GA': {
        'cities': ['atlanta', 'columbus', 'macon', 'savannah', 'warner-robins'],
        'state_slug': 'georgia',
        'quota': 50,
        'city_caps': {'atlanta': 24, 'columbus': 9, 'macon': 7, 'savannah': 7, 'warner-robins': 3},
    },
}
FILTERS = ['in-house-financing', 'bad-credit-car-dealerships', 'no-credit-check', '500-down']

# Explicitly excluded franchise/national-chain rooftops. Regional 1-3 rooftop
# independents are retained unless the directory/label itself identifies them as a chain.
CHAIN_PATTERNS = [
    r'\bdrivetime\b', r'\bbyrider\b', r'\bjd byrider\b', r'\bcar-?mart\b',
    r'\bcarmax\b', r'\bcarvana\b', r'\bechopark\b', r'\bautonation\b',
    r'\benterprise\b', r'\bhertz\b', r'\bokcarz\b', r'\bflorida fine cars\b',
    r'\bpars car sales\b', r'\bsouthern motors (acura|honda)\b', r'\bgrainger nissan\b',
]
CHAIN_RE = re.compile('|'.join(CHAIN_PATTERNS), re.I)
SUBPRIME_RE = re.compile(r'buy here pay here|in[- ]house financing|bad credit|no credit|all credit|credit situations|no credit check|\$\d+\s*down|low down payment', re.I)


def cache_name(url: str) -> Path:
    return CACHE / (re.sub(r'[^A-Za-z0-9]+', '_', url).strip('_')[:180] + '.html')


def fetch(url: str, refresh=False) -> str:
    path = cache_name(url)
    if path.exists() and not refresh:
        return path.read_text(encoding='utf-8', errors='replace')
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=25) as res:
        data = res.read().decode('utf-8', errors='replace')
    path.write_text(data, encoding='utf-8')
    time.sleep(0.16)  # intentionally gentle, single-threaded
    return data


def strip_tags(fragment: str) -> str:
    txt = re.sub(r'<script\b.*?</script>', ' ', fragment, flags=re.S | re.I)
    txt = re.sub(r'<style\b.*?</style>', ' ', txt, flags=re.S | re.I)
    txt = re.sub(r'<[^>]+>', ' ', txt)
    return re.sub(r'\s+', ' ', html.unescape(txt)).strip()


def absurl(href: str) -> str:
    return urllib.parse.urljoin(BASE, href)


def norm_phone(raw: str) -> str:
    digits = re.sub(r'\D', '', raw or '')
    if len(digits) == 10:
        digits = '1' + digits
    if len(digits) == 11 and digits.startswith('1'):
        return '+' + digits
    return ''


def parse_listing_cards(page_html: str):
    for art in re.findall(r'<article class="row">(.*?)</article>', page_html, re.S):
        nm = re.search(r'<h3><a href="([^"]+)"[^>]*>(.*?)</a>', art, re.S)
        if not nm:
            continue
        detail = absurl(nm.group(1))
        name = strip_tags(nm.group(2))
        blurb_m = re.search(r'<p class="blurb">(.*?)</p>', art, re.S)
        status_m = re.search(r'<span class="st">(.*?)</span>', art, re.S)
        tel_m = re.search(r'href="tel:([^"]+)"', art)
        addr_m = re.search(r'<dt>Address</dt><dd[^>]*>(.*?)</dd>', art, re.S)
        rating_m = re.search(r'<strong>([0-9.]+)</strong><span class="cnt">\(([\d,]+) reviews?\)</span>', art, re.S)
        yield {
            'name': name,
            'detail_url': detail,
            'blurb': strip_tags(blurb_m.group(1)) if blurb_m else '',
            'directory_status': strip_tags(status_m.group(1)) if status_m else '',
            'phone': norm_phone(tel_m.group(1)) if tel_m else '',
            'address_line': strip_tags(addr_m.group(1)) if addr_m else '',
            'rating': float(rating_m.group(1)) if rating_m else 0.0,
            'review_count': int(rating_m.group(2).replace(',', '')) if rating_m else 0,
        }


def jsonld_business(doc: str):
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', doc, re.S):
        try:
            obj = json.loads(html.unescape(m.group(1)))
        except Exception:
            continue
        graph = obj.get('@graph', []) if isinstance(obj, dict) else []
        for node in graph:
            typ = node.get('@type') if isinstance(node, dict) else None
            if typ == 'AutoDealer' or (isinstance(typ, list) and 'AutoDealer' in typ):
                return node
    return {}


def enrich_detail(rec):
    doc = fetch(rec['detail_url'])
    biz = jsonld_business(doc)
    addr = biz.get('address') or {}
    rec['name'] = biz.get('name') or rec['name']
    rec['website'] = biz.get('url') or ''
    rec['phone'] = norm_phone(biz.get('telephone') or rec['phone'])
    rec['street_address'] = addr.get('streetAddress') or ''
    rec['city'] = addr.get('addressLocality') or ''
    rec['state'] = addr.get('addressRegion') or ''
    rec['zip'] = addr.get('postalCode') or ''
    review = biz.get('review') or {}
    rec['directory_review_body'] = review.get('reviewBody') or ''
    m = re.search(r'<h2 id="class-h">.*?</h2><p>(.*?)</p>', doc, re.S | re.I)
    rec['financing_evidence'] = strip_tags(m.group(1)) if m else ''
    if not rec['financing_evidence']:
        rec['financing_evidence'] = rec['directory_review_body'] or rec['blurb']
    # Explicit chain marker occasionally appears in directory copy.
    text = strip_tags(doc[-25000:])
    rec['chain_flag'] = bool(CHAIN_RE.search(rec['name']) or re.search(r'\bchain\b', text, re.I))
    return rec


def collect_bhphfinder():
    all_records = {}
    for state, cfg in TARGETS.items():
        for metro in cfg['cities']:
            for filt in FILTERS:
                url = f"{BASE}/{cfg['state_slug']}/{metro}/{filt}/"
                try:
                    doc = fetch(url)
                except Exception as e:
                    print(f'WARN list fetch failed {url}: {e}')
                    continue
                for rec in parse_listing_cards(doc):
                    rec['metro'] = metro
                    rec['state_target'] = state
                    rec.setdefault('source_terms', [])
                    key = rec['detail_url']
                    if key in all_records:
                        if filt not in all_records[key]['source_terms']:
                            all_records[key]['source_terms'].append(filt)
                        continue
                    rec['source_terms'] = [filt]
                    rec['source_url'] = url
                    rec['source'] = 'BHPH Finder public dealer directory'
                    all_records[key] = rec

    # FL/GA do not have 50 directory-confirmed websites inside the target
    # metros, so broaden those states to the paginated public city list and keep
    # only cards whose listing description itself contains explicit subprime/BHPH
    # positioning. These are lower-confidence than website-confirmed rows and are
    # ranked accordingly; the exact listing language remains in evidence_quote.
    for state in ('FL', 'GA'):
        cfg = TARGETS[state]
        for metro in cfg['cities']:
            for page in range(1, 5):
                url = f"{BASE}/{cfg['state_slug']}/{metro}/" + (f'?page={page}' if page > 1 else '')
                try:
                    doc = fetch(url)
                except Exception as e:
                    print(f'WARN broad list fetch failed {url}: {e}')
                    break
                cards = list(parse_listing_cards(doc))
                if not cards:
                    break
                for rec in cards:
                    if not SUBPRIME_RE.search(rec.get('blurb', '')):
                        continue
                    rec['metro'] = metro
                    rec['state_target'] = state
                    key = rec['detail_url']
                    term = 'metro-listing-explicit-bhph-description'
                    if key in all_records:
                        if term not in all_records[key]['source_terms']:
                            all_records[key]['source_terms'].append(term)
                        # Preserve the explicit blurb when the card was first
                        # discovered through a sparse term-filter page.
                        if not all_records[key].get('blurb') and rec.get('blurb'):
                            all_records[key]['blurb'] = rec['blurb']
                        continue
                    rec['source_terms'] = [term]
                    rec['source_url'] = url
                    rec['source'] = 'BHPH Finder public dealer directory'
                    all_records[key] = rec
                if len(cards) < 20:
                    break
    enriched = []
    total = len(all_records)
    for i, rec in enumerate(all_records.values(), 1):
        try:
            enrich_detail(rec)
        except Exception as e:
            rec['enrichment_error'] = str(e)
        rec['evidence_ok'] = bool(SUBPRIME_RE.search(rec.get('financing_evidence', '') + ' ' + rec.get('blurb', '')))
        rec['independent_ok'] = not rec.get('chain_flag')
        rec['phone_ok'] = bool(rec.get('phone'))
        enriched.append(rec)
        if i % 25 == 0:
            print(f'enriched {i}/{total}')
    return enriched


def select_records(records):
    selected = []
    for state, cfg in TARGETS.items():
        pool = [r for r in records if r.get('state_target') == state and r.get('evidence_ok') and r.get('independent_ok') and r.get('phone_ok')]
        # Strong confirmed/website-read evidence first, then reputation, then smaller chains already excluded.
        def score(r):
            confirmed = 1 if re.search(r'^Yes\.|Confirmed buy here pay here|advertises in-house', r.get('financing_evidence', '') + ' ' + r.get('directory_review_body', ''), re.I) else 0
            return (confirmed, r.get('review_count', 0), r.get('rating', 0))
        pool.sort(key=score, reverse=True)
        chosen = []
        used_phones = set()
        counts = {c: 0 for c in cfg['cities']}
        # First pass preserves metro caps.
        for r in pool:
            metro = r['metro']
            if counts.get(metro, 0) >= cfg['city_caps'].get(metro, 999):
                continue
            if r['phone'] in used_phones:
                continue
            chosen.append(r)
            used_phones.add(r['phone'])
            counts[metro] = counts.get(metro, 0) + 1
            if len(chosen) >= cfg['quota']:
                break
        # Second pass fills state shortfall regardless of caps, still within target cities.
        if len(chosen) < cfg['quota']:
            for r in pool:
                if r in chosen or r['phone'] in used_phones:
                    continue
                chosen.append(r)
                used_phones.add(r['phone'])
                counts[r['metro']] = counts.get(r['metro'], 0) + 1
                if len(chosen) >= cfg['quota']:
                    break
        selected.extend(chosen)
        print(state, 'bhphfinder selected', len(chosen), 'by metro', counts, 'pool', len(pool))
    return selected


def write_outputs(records, selected):
    fields = ['state_target','metro','name','phone','street_address','city','state','zip','website','contact_name','evidence_quote','detail_url','source_url','source','source_terms','blurb','directory_status','directory_review_body','rating','review_count','chain_flag','financing_evidence']
    for r in records:
        evidence = r.get('financing_evidence') or ''
        # An "Unknown" detail explanation is provenance, not positioning evidence;
        # prefer the explicit public listing sentence in that case.
        if evidence.lower().startswith('unknown') and SUBPRIME_RE.search(r.get('blurb', '')):
            evidence = r.get('blurb') + ' [BHPH Finder listing description; dealer website not independently readable by directory]'
        if not evidence:
            evidence = r.get('blurb') or r.get('directory_review_body') or ''
        r['evidence_quote'] = evidence
        r.setdefault('contact_name','')
    with open(ROOT / 'bhph-wave1-candidates.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
        w.writeheader(); w.writerows(records)
    with open(ROOT / 'bhph-wave1-selected.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
        w.writeheader(); w.writerows(selected)
    (ROOT / 'bhph-wave1-selected.json').write_text(json.dumps(selected, indent=2, ensure_ascii=False), encoding='utf-8')


def main():
    records = collect_bhphfinder()
    selected = select_records(records)
    write_outputs(records, selected)
    print('candidates', len(records), 'selected', len(selected))
    print('selected by state', {s: sum(1 for r in selected if r['state_target'] == s) for s in TARGETS})

if __name__ == '__main__':
    main()

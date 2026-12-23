#!/usr/bin/env python3
"""Harvest genuinely published email addresses for bhph-wave1 dealers.

Conservative one-pass crawler: respects robots.txt when available, at most one host
per worker, a small per-host page budget, and only records addresses actually seen
on fetched pages (never pattern-guessed).
"""
import csv
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INPUT = ROOT / 'bhph-wave1-final.csv'
OUT = ROOT / 'bhph-wave1-emails.csv'
REPORT = ROOT / 'bhph-wave1-email-harvest-report.json'
CACHE = ROOT / 'bhph-email-cache'
OLD_CACHE = ROOT / 'dealer-site-cache'
CACHE.mkdir(exist_ok=True)

# A realistic browser UA per collection instructions. This is a low-volume,
# one-pass business-contact research crawl, not an unattended recurring bot.
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
MAX_WORKERS = 12
MAX_PAGES_PER_SITE = 4          # homepage + up to 3 contact-like pages
SITE_DEADLINE_SECONDS = 20.0
PER_REQUEST_TIMEOUT = 8
PER_HOST_DELAY = 0.85
BYTES_LIMIT = 750_000

EMAIL_RE = re.compile(r'(?<![A-Z0-9._%+\-])([A-Z0-9._%+\-]{1,64}@[A-Z0-9.\-]{1,253}\.[A-Z]{2,24})(?![A-Z0-9.\-])', re.I)
MAILTO_RE = re.compile(r'(?i)mailto\s*:\s*([^"\'<>\s]+)')
CFEMAIL_RE = re.compile(r'(?i)data-cfemail=["\']([0-9a-f]+)["\']')
CONTACTISH_RE = re.compile(r'contact|about|staff|team|location|hours|directions|dealership|finance|financing|credit', re.I)
NEGATIVE_PATH_RE = re.compile(r'inventory|vehicle|detail|blog|privacy|terms|career|job|review|testimonial|sitemap', re.I)
PARKED_RE = re.compile(r'this domain (?:is|may be) for sale|domain parking|parked free|sedo parking|hugedomains|buy this domain|godaddy auctions|afternic', re.I)

ROLE_LOCALS = {
    'info','sales','contact','hello','office','admin','support','service','inquiries','inquiry',
    'customerservice','customer-service','finance','financing','credit','general','mail','enquiries',
    'enquiry','salesdept','internet','leads','marketing','owner','gm','management','reception','help','csr','online'
}
BAD_LOCAL_PARTS = {
    'noreply','no-reply','donotreply','do-not-reply','mailer-daemon','postmaster','unsubscribe',
    'example','test','email','user','name','your-email','youremail','webmaster'
}
PLACEHOLDER_EMAILS = {
    'you@email.com','your@email.com','email@email.com','name@email.com','you@domain.com',
    'your-email@domain.com','info@example.com','email@example.com','test@test.com'
}
BAD_DOMAIN_PARTS = (
    'example.com','tecobirobot.com','bhphfinder.com','sentry.io','schema.org','w3.org',
    'googleapis.com','gstatic.com','facebook.com','instagram.com','twitter.com','x.com',
    'dealerinspire.com','dealeron.com','dealer.com','carsforsale.com','automanager.com',
    'godaddy.com','wixpress.com','squarespace.com','cloudflare.com','drive360.io','baeredge.net'
)
IMAGE_TLDS = {'png','jpg','jpeg','gif','webp','svg','css','js','ico','woff','woff2','ttf'}
FREE_MAIL = {'gmail.com','yahoo.com','aol.com','hotmail.com','outlook.com','att.net','bellsouth.net','comcast.net','icloud.com','msn.com','live.com','verizon.net'}
# Manual review of ambiguous wave-1 primaries: these are location/business inboxes,
# not individually named people, despite not matching the generic heuristics.
REVIEWED_TYPE_OVERRIDES = {'bisontampa@gmail.com': 'role', 'nasmarietta@gmail.com': 'role'}
COMMON_FIRST_NAMES = {
    'aaron','adam','adrian','alan','alex','alfredo','ali','allen','alvaro','andre','andrew','andy','angel','anthony','antonio','arnold','art','arthur','ben','benjamin','bill','billy','bob','bobby','brandon','brian','bruce','bryan','carl','carlos','chad','charles','charlie','chris','christian','cristiane','dan','daniel','danny','dave','david','dean','dennis','don','donald','doug','douglas','ed','eddie','edward','eric','frank','fred','gary','george','gerald','greg','gregory','harold','henry','jack','james','jason','jeff','jeffrey','jerry','jim','jimmy','joe','joel','john','johnny','jon','jorge','jose','joseph','josh','joshua','juan','justin','keith','ken','kenneth','kevin','larry','lee','luis','manny','marc','mark','matt','matthew','michael','miguel','mike','mitch','nick','paul','pedro','pete','peter','phil','phillip','ralph','randy','ray','richard','rick','robert','roberto','roger','ron','ronald','roy','ryan','sam','samuel','scott','sean','sergio','shawn','steve','steven','terry','thomas','tim','timothy','tom','tony','travis','victor','wayne','william','willie'
}

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []  # (href, anchor-text)
        self.text = []
        self._skip = 0
        self._a_href = None
        self._a_text = []
    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag in ('script','style','noscript','svg'):
            self._skip += 1
        if tag == 'a':
            attrs = dict(attrs)
            self._a_href = attrs.get('href')
            self._a_text = []
    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in ('script','style','noscript','svg') and self._skip:
            self._skip -= 1
        if tag == 'a' and self._a_href:
            self.links.append((self._a_href, ' '.join(self._a_text).strip()))
            self._a_href = None
            self._a_text = []
    def handle_data(self, data):
        if not self._skip:
            self.text.append(data)
            if self._a_href:
                self._a_text.append(data)


def cache_path(url):
    return CACHE / (re.sub(r'[^A-Za-z0-9]+', '_', url).strip('_')[:180] + '.html')


def old_cache_copy(url):
    """Return content from yesterday's dealer-site cache when its deterministic key exists."""
    p = OLD_CACHE / (re.sub(r'[^A-Za-z0-9]+', '_', url).strip('_')[:180] + '.html')
    if p.exists():
        try:
            return p.read_text(encoding='utf-8', errors='replace')
        except Exception:
            return None
    return None


def normalize_url(raw):
    raw = (raw or '').strip()
    if not raw:
        return None
    if not re.match(r'(?i)^https?://', raw):
        raw = 'https://' + raw
    parts = urllib.parse.urlsplit(raw)
    if not parts.netloc:
        return None
    return urllib.parse.urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path or '/', parts.query, ''))


def host_key(url):
    return urllib.parse.urlsplit(url).netloc.lower().replace('www.', '')


def decode_doc(raw, content_type=''):
    charset = 'utf-8'
    m = re.search(r'charset=([\w.\-]+)', content_type or '', re.I)
    if m:
        charset = m.group(1)
    try:
        return raw.decode(charset, 'replace')
    except Exception:
        return raw.decode('utf-8', 'replace')


def fetch_uncached(url, timeout=PER_REQUEST_TIMEOUT, binary_limit=BYTES_LIMIT):
    req = urllib.request.Request(url, headers={
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
    })
    with urllib.request.urlopen(req, timeout=timeout) as res:
        raw = res.read(binary_limit)
        ctype = res.headers.get('content-type', '')
        final_url = res.geturl()
        status = getattr(res, 'status', 200)
    return decode_doc(raw, ctype), final_url, status, ctype


def fetch_page(url):
    """Fetch HTML, using both current and prior deterministic caches."""
    p = cache_path(url)
    if p.exists():
        return p.read_text(encoding='utf-8', errors='replace'), url, 200, 'text/html', True
    old = old_cache_copy(url)
    if old is not None:
        try:
            p.write_text(old, encoding='utf-8')
        except Exception:
            pass
        return old, url, 200, 'text/html', True
    doc, final_url, status, ctype = fetch_uncached(url)
    # Some serverless/dealer-platform pages omit a useful content-type; accept if HTML-like.
    if b'<html' not in doc[:4000].lower().encode('utf-8', 'ignore') and '<html' not in doc[:4000].lower() and 'text/html' not in ctype.lower() and 'application/xhtml' not in ctype.lower():
        raise ValueError('non-html response')
    try:
        p.write_text(doc, encoding='utf-8')
    except Exception:
        pass
    return doc, final_url, status, ctype, False


def robots_for(url):
    parts = urllib.parse.urlsplit(url)
    robots_url = f'{parts.scheme}://{parts.netloc}/robots.txt'
    try:
        body, _, status, _ = fetch_uncached(robots_url, timeout=5, binary_limit=120_000)
        rp = urllib.robotparser.RobotFileParser(robots_url)
        rp.parse(body.splitlines())
        return rp, 'fetched'
    except urllib.error.HTTPError as e:
        # No usable robots file. 401/403/404 mean ordinary access is not robots-barred.
        if e.code in (401, 403, 404):
            return None, 'absent'
        return None, f'http-{e.code}'
    except Exception as e:
        return None, 'unavailable:' + str(e)[:70]


def robots_allows(rp, url):
    if rp is None:
        return True
    try:
        # RobotFileParser already implements most-specific-group fallback to '*'.
        return rp.can_fetch(UA, url)
    except Exception:
        return True


def decode_cfemail(hexstr):
    try:
        data = bytes.fromhex(hexstr)
        key = data[0]
        return ''.join(chr(b ^ key) for b in data[1:])
    except Exception:
        return ''


def clean_email(raw):
    if not raw:
        return None
    val = html.unescape(urllib.parse.unquote(str(raw))).strip().lower()
    val = val.replace('\\u0040', '@').replace('\\u002e', '.')
    val = re.sub(r'(?i)^mailto:', '', val)
    val = val.split('?')[0].split('&')[0].split('#')[0]
    val = val.strip(' \t\r\n<>"\'`.,;:!()[]{}|\\')
    # Strip HTML fragments occasionally caught adjacent to an address.
    val = re.sub(r'<[^>]+>$', '', val).strip('.,;:')
    if ',' in val:
        val = val.split(',')[0].strip()
    if not val or len(val) > 254 or '@' not in val or val in PLACEHOLDER_EMAILS:
        return None
    if not re.fullmatch(r'[a-z0-9._%+\-]{1,64}@[a-z0-9.\-]{1,253}\.[a-z]{2,24}', val):
        return None
    local, domain = val.rsplit('@', 1)
    tld = domain.rsplit('.', 1)[-1]
    if tld in IMAGE_TLDS or '..' in val or local.startswith('.') or local.endswith('.'):
        return None
    if local in BAD_LOCAL_PARTS or local.startswith(('noreply', 'no-reply', 'donotreply', 'adf_xml')):
        return None
    if any(bad == domain or domain.endswith('.' + bad) for bad in BAD_DOMAIN_PARTS):
        return None
    if domain.endswith(('.png','.jpg','.jpeg','.gif','.webp','.svg','.css','.js')):
        return None
    labels = domain.split('.')
    if any(not x or len(x) > 63 or x.startswith('-') or x.endswith('-') for x in labels):
        return None
    return val


def text_variants(doc):
    base = html.unescape(doc)
    variants = [base]
    # Decode JavaScript unicode escapes sufficiently for email extraction.
    variants.append(re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), base))
    # Deliberately obfuscated addresses such as "name [at] domain [dot] com".
    # Do NOT rewrite natural-language "at"/"dot": phrases like "online at
    # www.example.com" or "contact form at example.com" would otherwise become
    # fabricated addresses, violating the harvest-only rule.
    ob = re.sub(r'(?i)\s*(?:\[|\{|\()\s*at\s*(?:\]|\}|\))\s*', '@', base)
    ob = re.sub(r'(?i)\s*(?:\[|\{|\()\s*dot\s*(?:\]|\}|\))\s*', '.', ob)
    variants.append(html.unescape(ob))
    # Visible text catches addresses split across inline tags.
    parser = PageParser()
    try:
        parser.feed(base)
    except Exception:
        pass
    variants.append(' '.join(parser.text))
    return variants


def extract_emails(doc):
    found = {}
    # Cloudflare's standard data-cfemail encoding.
    for m in CFEMAIL_RE.finditer(doc):
        val = clean_email(decode_cfemail(m.group(1)))
        if val:
            found[val] = 'cloudflare-decode'
    # Real mailto links are the strongest evidence.
    for m in MAILTO_RE.finditer(doc):
        for piece in re.split(r'[,;]', urllib.parse.unquote(m.group(1))):
            val = clean_email(piece)
            if val:
                found[val] = 'mailto'
    for text in text_variants(doc):
        for m in EMAIL_RE.finditer(text):
            val = clean_email(m.group(1))
            if val and val not in found:
                found[val] = 'page-text'
    return found


def parse_links(doc, base_url):
    parser = PageParser()
    try:
        parser.feed(doc)
    except Exception:
        pass
    base_host = host_key(base_url)
    scored = []
    seen = set()
    for href, anchor in parser.links:
        if not href or href.lower().startswith(('mailto:', 'tel:', 'javascript:', '#')):
            continue
        full = urllib.parse.urljoin(base_url, href)
        parts = urllib.parse.urlsplit(full)
        if parts.scheme not in ('http', 'https'):
            continue
        if host_key(full) != base_host:
            continue
        clean = urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path or '/', '', ''))
        if clean in seen or clean.rstrip('/') == base_url.rstrip('/'):
            continue
        seen.add(clean)
        hay = (urllib.parse.unquote(parts.path or '') + ' ' + (anchor or '')).strip()
        score = 0
        if re.search(r'contact', hay, re.I): score += 8
        if re.search(r'about', hay, re.I): score += 5
        if re.search(r'staff|team|location|hours|directions|dealership', hay, re.I): score += 4
        if re.search(r'finance|financing|credit', hay, re.I): score += 2
        if NEGATIVE_PATH_RE.search(hay): score -= 5
        if score > 0:
            scored.append((score, clean, hay[:80]))
    scored.sort(key=lambda x: (-x[0], len(x[1])))
    return [x[1] for x in scored]


def email_type(email, dealer_name, contact_name=''):
    """Best-effort role/personal label; never affects whether an email counts."""
    if email in REVIEWED_TYPE_OVERRIDES:
        return REVIEWED_TYPE_OVERRIDES[email]
    local, domain = email.split('@', 1)
    compact_local = re.sub(r'[^a-z0-9]', '', local)
    normalized_dealer = re.sub(r'[^a-z0-9]', '', (dealer_name or '').lower())
    raw_dealer_tokens = [t for t in re.split(r'[^a-z0-9]+', (dealer_name or '').lower()) if t]
    dealer_tokens = [t for t in raw_dealer_tokens if len(t) >= 4 and t not in {'auto','autos','sales','motors','motor','cars','car','credit','used','llc','inc'}]
    acronym = ''.join(t[0] for t in raw_dealer_tokens if t not in {'auto','autos','sales','motors','motor','cars','car','credit','used','llc','inc','buy','here','pay'})
    contact_tokens = [t for t in re.split(r'[^a-z]+', (contact_name or '').lower()) if len(t) >= 3]
    explicit_role = local in ROLE_LOCALS or any(local.startswith(r) or local.endswith(r) for r in ROLE_LOCALS if len(r) >= 4)
    brand_hit = any(t in compact_local for t in dealer_tokens) or bool(normalized_dealer and (compact_local in normalized_dealer or normalized_dealer[:10] in compact_local))
    acronym_hit = len(acronym) >= 2 and compact_local.startswith(acronym)
    initial_plus_brand = any(len(compact_local) == len(t) + 1 and compact_local[1:] == t for t in dealer_tokens)

    if contact_tokens and any(t in compact_local for t in contact_tokens):
        return 'personal'
    if explicit_role:
        return 'role'
    if initial_plus_brand:
        return 'personal'
    # A business name plus an individual's name (allrichjoshua@) is still a
    # personal inbox; plain business-named free-mail inboxes are role inboxes.
    if brand_hit and domain in FREE_MAIL:
        if any(compact_local.endswith(fn) and len(compact_local) > len(fn) + 3 for fn in COMMON_FIRST_NAMES if len(fn) >= 4):
            return 'personal'
        return 'role'
    if brand_hit or acronym_hit:
        return 'role'
    # On a dealership domain, non-role alphabetic mailboxes are usually staff.
    if domain not in FREE_MAIL and re.fullmatch(r'[a-z][a-z0-9._\-]{2,}', local):
        return 'personal'
    if any(t in compact_local for t in COMMON_FIRST_NAMES if len(t) >= 4):
        return 'personal'
    return 'personal' if re.fullmatch(r'[a-z][a-z0-9._\-]{2,}', local) else 'role'


def rank_email(email, evidence, page_url, dealer_domain):
    local, domain = email.split('@', 1)
    score = 0
    if evidence == 'mailto': score += 25
    if evidence == 'cloudflare-decode': score += 20
    if re.search(r'contact|about', page_url, re.I): score += 12
    if domain == dealer_domain or domain.endswith('.' + dealer_domain): score += 18
    if local in ROLE_LOCALS or any(local.startswith(r) for r in ('sales','info','contact')): score += 12
    if domain in FREE_MAIL: score += 4
    if re.search(r'finance|credit', page_url, re.I): score += 2
    return score


def scan_dealer(row):
    started = time.monotonic()
    name = row.get('name') or row.get('company_name') or ''
    phone = row.get('phone') or ''
    raw_site = (row.get('website') or '').strip()
    diag = {
        'name': name, 'phone': phone, 'website': raw_site, 'status': '', 'pages_fetched': 0,
        'cache_pages': 0, 'emails': [], 'errors': [], 'robots': '', 'parked': False,
    }
    if not raw_site:
        diag['status'] = 'skipped-no-website'
        return diag
    initial = normalize_url(raw_site)
    if not initial:
        diag['status'] = 'invalid-website'
        return diag

    # Try the published scheme first, then the opposite scheme once if the host is unreachable.
    parts = urllib.parse.urlsplit(initial)
    alternate = urllib.parse.urlunsplit(('http' if parts.scheme == 'https' else 'https', parts.netloc, parts.path or '/', parts.query, ''))
    start_url = initial
    root_doc = final_root = None
    root_error = None
    rp = None

    for attempt_i, candidate in enumerate([initial, alternate]):
        if time.monotonic() - started > SITE_DEADLINE_SECONDS:
            break
        try:
            rp, rstat = robots_for(candidate)
            diag['robots'] = rstat
            if rp is not None and not robots_allows(rp, candidate):
                diag['status'] = 'robots-disallowed'
                return diag
            doc, final_url, status, ctype, cache_hit = fetch_page(candidate)
            root_doc, final_root = doc, final_url
            diag['pages_fetched'] += 1
            diag['cache_pages'] += int(bool(cache_hit))
            break
        except Exception as e:
            root_error = f'{type(e).__name__}: {str(e)[:120]}'
            if attempt_i == 0:
                continue
    if root_doc is None:
        diag['status'] = 'fetch-failed'
        diag['errors'].append(root_error or 'fetch failed')
        return diag

    if PARKED_RE.search(root_doc[:120000]):
        diag['parked'] = True

    base_for_links = final_root or start_url
    dealer_domain = host_key(base_for_links)
    found = {}
    page_evidence = {}

    def add_page(doc, page_url):
        nonlocal found
        emails = extract_emails(doc)
        for em, ev in emails.items():
            current = (ev, page_url)
            if em not in found:
                found[em] = current
            else:
                old_ev, old_url = found[em]
                if rank_email(em, ev, page_url, dealer_domain) > rank_email(em, old_ev, old_url, dealer_domain):
                    found[em] = current

    add_page(root_doc, base_for_links)

    candidates = parse_links(root_doc, base_for_links)
    # Add a very small set of conventional contact/about paths after discovered links.
    root_parts = urllib.parse.urlsplit(base_for_links)
    base = f'{root_parts.scheme}://{root_parts.netloc}'
    for path in ('/contact', '/contact-us', '/contactus', '/about', '/about-us'):
        conventional = base + path
        if conventional not in candidates and conventional.rstrip('/') != base_for_links.rstrip('/'):
            candidates.append(conventional)

    fetched_urls = {re.sub(r'/+$', '', base_for_links.lower())}
    for link in candidates:
        if diag['pages_fetched'] >= MAX_PAGES_PER_SITE:
            break
        if time.monotonic() - started > SITE_DEADLINE_SECONDS:
            diag['errors'].append('site-deadline-reached')
            break
        norm = re.sub(r'/+$', '', link.lower())
        if norm in fetched_urls:
            continue
        fetched_urls.add(norm)
        if rp is not None and not robots_allows(rp, link):
            diag['errors'].append('robots-blocked-contact:' + urllib.parse.urlsplit(link).path)
            continue
        time.sleep(PER_HOST_DELAY)
        try:
            doc, final_url, status, ctype, cache_hit = fetch_page(link)
            diag['pages_fetched'] += 1
            diag['cache_pages'] += int(bool(cache_hit))
            if PARKED_RE.search(doc[:120000]):
                diag['parked'] = True
            add_page(doc, final_url or link)
        except urllib.error.HTTPError as e:
            diag['pages_fetched'] += 1
            if e.code not in (404, 410):
                diag['errors'].append(f'{urllib.parse.urlsplit(link).path}: http-{e.code}')
        except Exception as e:
            diag['pages_fetched'] += 1
            diag['errors'].append(f'{urllib.parse.urlsplit(link).path}: {type(e).__name__}')

    rows = []
    for em, (ev, page_url) in found.items():
        rows.append({
            'email': em,
            'source_url': page_url,
            'evidence_method': ev,
            'email_type': email_type(em, name, row.get('contact_name') or ''),
            'rank': rank_email(em, ev, page_url, dealer_domain),
        })
    rows.sort(key=lambda x: (-x['rank'], x['email']))
    diag['emails'] = rows
    if rows:
        diag['status'] = 'emails-found'
    elif diag['parked']:
        diag['status'] = 'parked-or-for-sale-no-email'
    else:
        diag['status'] = 'no-published-email-found'
    return diag


def main():
    dealers = list(csv.DictReader(open(INPUT, encoding='utf-8')))
    print(f'scanning {len(dealers)} dealers; sites={sum(bool((r.get("website") or "").strip()) for r in dealers)}')
    diagnostics = []
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as ex:
        futs = {ex.submit(scan_dealer, row): row for row in dealers}
        done = 0
        for fut in as_completed(futs):
            try:
                diagnostics.append(fut.result())
            except Exception as e:
                row = futs[fut]
                diagnostics.append({'name': row.get('name',''), 'phone': row.get('phone',''), 'website': row.get('website',''), 'status': 'worker-error', 'pages_fetched': 0, 'cache_pages': 0, 'emails': [], 'errors': [str(e)[:150]], 'robots': '', 'parked': False})
            done += 1
            if done % 15 == 0 or done == len(dealers):
                print(f'progress {done}/{len(dealers)}', flush=True)

    out_rows = []
    dealers_yielded = set()
    total_harvested_unique = set()
    alternate_count = 0
    for diag in diagnostics:
        # The CSV is CRM/outreach-shaped: one best-ranked address per dealer.
        # Additional genuinely observed addresses remain in the JSON diagnostics.
        items = diag.get('emails') or []
        if not items:
            continue
        dealers_yielded.add(diag['phone'])
        for item in items:
            total_harvested_unique.add(item['email'])
        alternate_count += max(0, len(items) - 1)
        item = items[0]
        out_rows.append({
            'dealer_name': diag['name'],
            'phone': diag['phone'],
            'email': item['email'],
            'source_url': item['source_url'],
            'email_type': item['email_type'],
        })
    order = {r['phone']: i for i, r in enumerate(dealers)}
    out_rows.sort(key=lambda r: order.get(r['phone'], 999))
    with open(OUT, 'w', newline='', encoding='utf-8') as f:
        fields = ['dealer_name', 'phone', 'email', 'source_url', 'email_type']
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(out_rows)

    status_counts = {}
    for d in diagnostics:
        status_counts[d.get('status','unknown')] = status_counts.get(d.get('status','unknown'), 0) + 1
    report = {
        'input_rows': len(dealers),
        'dealers_with_websites': sum(bool((r.get('website') or '').strip()) for r in dealers),
        'dealers_without_websites': sum(not bool((r.get('website') or '').strip()) for r in dealers),
        'dealers_yielding_emails': len(dealers_yielded),
        'email_rows': len(out_rows),
        'unique_emails': len({r['email'] for r in out_rows}),
        'total_unique_emails_observed_including_alternates': len(total_harvested_unique),
        'alternate_emails_in_json_not_csv': alternate_count,
        'status_counts': status_counts,
        'parked_or_for_sale': sum(bool(d.get('parked')) for d in diagnostics),
        'cache_pages': sum(int(d.get('cache_pages') or 0) for d in diagnostics),
        'pages_attempted_or_cached': sum(int(d.get('pages_fetched') or 0) for d in diagnostics),
        'diagnostics': diagnostics,
    }
    REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({k: v for k, v in report.items() if k != 'diagnostics'}, indent=2))

if __name__ == '__main__':
    main()

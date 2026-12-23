#!/usr/bin/env python3
"""Collect first-wave small-trucking-carrier prospects for Prime Transit outreach.

Primary source: FMCSA Company Census File, published free and public by the U.S.
Department of Transportation on data.transportation.gov (Socrata dataset az4n-8mr2).
The file is the census of record for entities registered with FMCSA and includes
company legal/DBA name, phone, officer name, email when the carrier filed one,
power units, drivers, operating status and USDOT/MC docket numbers. No scraping,
no login, no fabricated data — everything comes verbatim from the census API.

Targeting logic:
- 1-20 power units (the small-fleet / owner-operator segment that answers its
  own phone and feels dispatch/IFTA/compliance pain).
- carrier_operation='A' (interstate) AND an active MC/FF docket (docket1) —
  for-hire authority holders, not private fleets hauling their own product.
- status_code='A' (active authority in census).
- MCS-150 updated on/after 2024-01-01 as a freshness proxy (stale filings are
  often zombie registrations).
- Metro coverage via ZIP3 prefixes of the physical address.
"""
import csv
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / 'carrier-cache'
CACHE.mkdir(exist_ok=True)
API = 'https://data.transportation.gov/resource/az4n-8mr2.json'

# Metro definitions as ZIP3 prefixes (physical-address zip).
TARGETS = {
    'FL': {
        'quota': 50,
        'metros': {
            'orlando': {'zips': ['327', '328', '329', '347', '348'], 'cap': 18},
            'tampa': {'zips': ['335', '336', '337', '346'], 'cap': 17},
            'jacksonville': {'zips': ['320', '322'], 'cap': 15},
        },
    },
    'TX': {
        'quota': 50,
        'metros': {
            'houston': {'zips': ['770', '772', '773', '774', '775'], 'cap': 25},
            'dallas': {'zips': ['750', '751', '752', '753'], 'cap': 25},
        },
    },
    'GA': {
        'quota': 50,
        'metros': {
            'atlanta': {'zips': ['300', '301', '302', '303'], 'cap': 35},
            'macon': {'zips': ['310', '312'], 'cap': 15},
        },
    },
}

SELECT = ','.join([
    'dot_number', 'legal_name', 'dba_name', 'phy_street', 'phy_city', 'phy_state', 'phy_zip',
    'phone', 'cell_phone', 'fax', 'email_address', 'company_officer_1', 'company_officer_2',
    'carrier_operation', 'power_units', 'truck_units', 'total_drivers', 'total_cdl',
    'docket1prefix', 'docket1', 'docket2prefix', 'docket2', 'add_date', 'mcs150_date',
    'mcs150_mileage', 'mcs150_mileage_year', 'interstate_beyond_100_miles', 'status_code', 'hm_ind',
])


def fetch(state, zip3s, limit=2000):
    zippart = ' OR '.join(f"phy_zip like '{z}%'" for z in zip3s)
    where = (
        f"phy_state='{state}' AND status_code='A' AND carrier_operation='A' "
        # NOTE: power_units is a TEXT column in the census — an explicit IN list,
        # not BETWEEN, which would compare lexicographically.
        f"AND power_units in('1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20') AND phone is not null "
        f"AND docket1 is not null AND mcs150_date >= '20240101' AND ({zippart})"
    )
    params = {
        '$select': SELECT,
        '$where': where,
        '$limit': str(limit),
        '$order': 'add_date DESC',
    }
    url = API + '?' + urllib.parse.urlencode(params)
    cache = CACHE / (re.sub(r'[^A-Za-z0-9]+', '_', url)[-180:] + '.json')
    if cache.exists():
        return json.loads(cache.read_text())
    req = urllib.request.Request(url, headers={'User-Agent': 'SettleInPeace-B2B-partner-research/1.0 (public census data pull)'})
    with urllib.request.urlopen(req, timeout=60) as res:
        rows = json.loads(res.read().decode('utf-8'))
    cache.write_text(json.dumps(rows))
    return rows


def norm_phone(raw):
    digits = re.sub(r'\D', '', raw or '')
    if len(digits) == 10:
        digits = '1' + digits
    if len(digits) == 11 and digits.startswith('1'):
        return '+' + digits
    return ''


def trim(name):
    return re.sub(r'\s+', ' ', (name or '')).strip()


def collect():
    candidates = {}
    for state, cfg in TARGETS.items():
        for metro, mcfg in cfg['metros'].items():
            rows = fetch(state, mcfg['zips'])
            print(f'{state}/{metro}: {len(rows)} census rows')
            for row in rows:
                phone = norm_phone(row.get('phone'))
                if not phone:
                    continue
                pu = int(row.get('power_units') or 0)
                if not (1 <= pu <= 20):
                    continue
                email = (row.get('email_address') or '').strip()
                # The census is a self-reported filing; keep emails exactly as
                # filed, drop obvious junk placeholders.
                if email and ('@' not in email or len(email) < 6):
                    email = ''
                dot = row.get('dot_number')
                rec = {
                    'state_target': state,
                    'metro': metro,
                    'dot_number': dot,
                    'mc_number': (row.get('docket1prefix') or '') + (row.get('docket1') or ''),
                    'legal_name': trim(row.get('legal_name')),
                    'dba_name': trim(row.get('dba_name')),
                    'name': trim(row.get('dba_name')) or trim(row.get('legal_name')),
                    'phone': phone,
                    'cell_phone': norm_phone(row.get('cell_phone')),
                    'email': email,
                    'officer_1': trim(row.get('company_officer_1')),
                    'officer_2': trim(row.get('company_officer_2')),
                    'power_units': pu,
                    'truck_units': row.get('truck_units') or '',
                    'total_drivers': row.get('total_drivers') or '',
                    'total_cdl': row.get('total_cdl') or '',
                    'street_address': trim(row.get('phy_street')),
                    'city': trim(row.get('phy_city')).title(),
                    'state': state,
                    'zip': (row.get('phy_zip') or '')[:5],
                    'add_date': row.get('add_date') or '',
                    'mcs150_date': row.get('mcs150_date') or '',
                    'mcs150_mileage': row.get('mcs150_mileage') or '',
                    'hm_ind': row.get('hm_ind') or '',
                    'source_url': 'https://data.transportation.gov/d/az4n-8mr2 (FMCSA Company Census File)',
                    'snapshot_url': f'https://safer.fmcsa.dot.gov/query.asp?searchtype=ANY&query_type=queryCarrierSnapshot&query_param=USDOT&query_string={dot}',
                    'source': 'FMCSA Company Census File (data.transportation.gov, U.S. DOT public data)',
                }
                key = phone
                if key in candidates:
                    # Same phone = same operation; keep the first (metro-canonical).
                    continue
                candidates[key] = rec
    return list(candidates.values())


def select(records):
    selected = []
    used_phones = set()
    for state, cfg in TARGETS.items():
        pool = [r for r in records if r['state_target'] == state]
        # Stratified selection across the 1-20 band: bias to owner-operators
        # (1-2 units) but include 3-5 and 6-20 small fleets that feel dispatch
        # pain most. Per bucket: most recent MCS-150 first, email-on-filing first.
        buckets = [(1, 2, 20), (3, 5, 20), (6, 20, 10)]
        chosen = []
        counts = {m: 0 for m in cfg['metros']}
        for lo, hi, target in buckets:
            bpool = [r for r in pool if lo <= r['power_units'] <= hi]

            def score(r):
                return (1 if r['email'] else 0, r.get('mcs150_date') or '')
            bpool.sort(key=score, reverse=True)
            got = 0
            # Pass A: respect metro caps.
            for r in bpool:
                if got >= target:
                    break
                m = r['metro']
                cap = cfg['metros'][m]['cap']
                if counts.get(m, 0) >= cap or r['phone'] in used_phones or r in chosen:
                    continue
                chosen.append(r)
                used_phones.add(r['phone'])
                counts[m] = counts.get(m, 0) + 1
                got += 1
            # Pass B: fill bucket regardless of caps.
            if got < target:
                for r in bpool:
                    if got >= target:
                        break
                    if r['phone'] in used_phones or r in chosen:
                        continue
                    chosen.append(r)
                    used_phones.add(r['phone'])
                    counts[r['metro']] = counts.get(r['metro'], 0) + 1
                    got += 1
        # Top up to the state quota from the whole pool if a bucket fell short.
        if len(chosen) < cfg['quota']:
            rest = sorted(pool, key=lambda r: (1 if r['email'] else 0, r.get('mcs150_date') or ''), reverse=True)
            for r in rest:
                if r['phone'] in used_phones or r in chosen:
                    continue
                chosen.append(r)
                used_phones.add(r['phone'])
                counts[r['metro']] = counts.get(r['metro'], 0) + 1
                if len(chosen) >= cfg['quota']:
                    break
        selected.extend(chosen)
        print(state, 'selected', len(chosen), 'by metro', counts, 'pool', len(pool))
    return selected


def write_outputs(records, selected):
    fields = ['state_target', 'metro', 'dot_number', 'mc_number', 'legal_name', 'dba_name', 'name',
              'phone', 'cell_phone', 'email', 'officer_1', 'officer_2', 'power_units', 'truck_units',
              'total_drivers', 'total_cdl', 'street_address', 'city', 'state', 'zip', 'add_date',
              'mcs150_date', 'mcs150_mileage', 'hm_ind', 'source_url', 'snapshot_url', 'source']
    for fname, rows in [('carrier-wave1-candidates.csv', records), ('carrier-wave1-selected.csv', selected)]:
        with open(ROOT / fname, 'w', newline='', encoding='utf-8') as f:
            w = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
            w.writeheader()
            w.writerows(rows)
    (ROOT / 'carrier-wave1-selected.json').write_text(json.dumps(selected, indent=2, ensure_ascii=False), encoding='utf-8')


def main():
    records = collect()
    selected = select(records)
    write_outputs(records, selected)
    print('candidates', len(records), 'selected', len(selected))
    print('selected by state', {s: sum(1 for r in selected if r['state_target'] == s) for s in TARGETS})


if __name__ == '__main__':
    main()

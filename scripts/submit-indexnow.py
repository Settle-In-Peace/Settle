#!/usr/bin/env python3
"""Submit settleinpeace.com URLs to Bing via IndexNow for instant indexing.

Usage: python3 scripts/submit-indexnow.py [url ...]
With no args, submits every URL in the live sitemap.
Re-run after publishing content batches — IndexNow pings replace the
organic crawl-discovery wait on Bing/Yandex.
"""
import json, sys, urllib.request

KEY = '6479fd329d01479a8c0f517bcae5da82'
HOST = 'settleinpeace.com'
ENDPOINT = 'https://www.bing.com/indexnow'

def sitemap_urls():
    data = urllib.request.urlopen(f'https://{HOST}/sitemap.xml').read().decode()
    import re
    return re.findall(r'https://settleinpeace\.com[^<\s]*', data)

def submit(urls):
    payload = {
        'host': HOST,
        'key': KEY,
        'keyLocation': f'https://{HOST}/{KEY}.txt',
        'urlList': urls[:10000],
    }
    req = urllib.request.Request(
        ENDPOINT, data=json.dumps(payload).encode(),
        headers={'Content-Type': 'application/json; charset=utf-8'})
    r = urllib.request.urlopen(req)
    print(f'IndexNow: HTTP {r.status} — {len(payload["urlList"])} URLs submitted')

if __name__ == '__main__':
    urls = sys.argv[1:] or sitemap_urls()
    print(f'submitting {len(urls)} urls')
    submit(urls)

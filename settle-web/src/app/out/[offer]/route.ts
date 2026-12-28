import { after } from 'next/server';
import { PARTNER_OFFERS } from '../../../config/partner-offers';
import { BUSINESS_CREDIT_OFFERS } from '../../../config/business-credit-offers';

const ALL_OFFERS = [...PARTNER_OFFERS, ...BUSINESS_CREDIT_OFFERS];

export const dynamic = 'force-dynamic';

/**
 * Affiliate click-through redirect — /out/curadebt → 302 to the partner URL.
 * The offer id is resolved server-side from PARTNER_OFFERS so the route
 * can't be used as an open redirect to arbitrary destinations. Every click
 * generates a click id recorded server-side via the api's ingest endpoint
 * (fire-and-forget with next/server `after` — the redirect never waits on
 * analytics). Where the network supports a standard sub-id param (Awin
 * clickref), the id is appended so conversion postbacks join back to the
 * click row. Keep links marked rel="sponsored nofollow" at the source.
 */

const clickIdFor = () => {
  const bytes = new Uint8Array(15);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('').replace(/[^a-z0-9]/gi, '').slice(0, 20) ||
    Math.random().toString(36).slice(2, 22);
};

const withSubId = (url: string, clickId: string): string => {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('awin1.com') || u.hostname.endsWith('awin.com')) {
      u.searchParams.set('clickref', clickId);
      return u.toString();
    }
  } catch {
    /* fall through — use the configured URL untouched */
  }
  return url;
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ offer: string }> },
) {
  const { offer } = await params;
  const match = ALL_OFFERS.find((o) => o.id === offer);
  if (!match) {
    return new Response('Not found', { status: 404 });
  }

  const clickId = clickIdFor();
  const referer = request.headers.get('referer') || '';
  const userAgent = request.headers.get('user-agent') || '';

  after(async () => {
    try {
      const base = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';
      await fetch(`${base}/affiliates/clicks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offer: match.id, clickId, referer, userAgent }),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // analytics is best-effort — never break the redirect over it
    }
  });

  return Response.redirect(withSubId(match.url, clickId), 302);
}

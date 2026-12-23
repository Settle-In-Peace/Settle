// Partner referral attribution persistence.
//
// Partner codes (SIP-XXXXXX) are a separate system from consumer refer-a-friend
// codes — nothing here touches the consumer referralCode registration path.
// When a consumer lands on /r/SIP-XXXXXX the code is stored locally so it
// survives the trip through registration or login, and is auto-attached to the
// fresh account immediately after authentication succeeds.

import { getToken } from './auth';
import { API_URL } from './apiUrl';

const PARTNER_CODE_KEY = 'sip_partner_referral_code';
const PARTNER_CODE_TS_KEY = 'sip_partner_referral_code_ts';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const normalize = (code: string): string =>
  code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);

export function storePartnerCode(code: string): void {
  if (typeof window === 'undefined') return;
  const cleaned = normalize(code);
  if (!cleaned.startsWith('SIP-')) return;
  try {
    localStorage.setItem(PARTNER_CODE_KEY, cleaned);
    localStorage.setItem(PARTNER_CODE_TS_KEY, String(Date.now()));
  } catch {
    // storage unavailable — attribution is best-effort, never blocks signup
  }
}

export function getStoredPartnerCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const code = localStorage.getItem(PARTNER_CODE_KEY);
    const ts = Number(localStorage.getItem(PARTNER_CODE_TS_KEY) || 0);
    if (!code) return null;
    if (!ts || Date.now() - ts > MAX_AGE_MS) {
      clearStoredPartnerCode();
      return null;
    }
    return code;
  } catch {
    return null;
  }
}

export function clearStoredPartnerCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PARTNER_CODE_KEY);
    localStorage.removeItem(PARTNER_CODE_TS_KEY);
  } catch {
    // ignore
  }
}

/**
 * Best-effort auto-attach of a stored partner code to the just-authenticated
 * account. Resolves in all cases — expired/invalid codes, network failures,
 * and missing tokens never reject and never block registration or login.
 * Consent defaults OFF; the /r/:code page remains the consent opt-in UI and
 * its attach call is idempotent, so a repeat attach only upgrades sharing.
 */
export async function attachStoredPartnerCode(): Promise<void> {
  const code = getStoredPartnerCode();
  if (!code) return;
  const token = getToken();
  if (!token) return;
  try {
    const res = await fetch(`${API_URL}/referral-partners/track/${encodeURIComponent(code)}/attach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ consentToShare: false }),
    });
    if (res.ok || res.status === 404 || res.status === 400) {
      // Attached, or definitively rejected (unknown/inactive code) — either way
      // retrying later can't help, so stop carrying the code.
      clearStoredPartnerCode();
    }
    // 401/5xx: leave the code stored so the next login can retry.
  } catch {
    // Network failure — leave the code stored for the next attempt.
  }
}

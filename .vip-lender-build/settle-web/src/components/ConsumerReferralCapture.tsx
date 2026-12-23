'use client';

import { useEffect } from 'react';
import { API_URL } from '@/lib/apiUrl';

const CODE_KEY = 'sip_consumer_referral_code';
const CLICK_KEY = 'sip_consumer_referral_click_id';

const cleanCode = (value: string | null): string =>
  (value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);

/**
 * Captures consumer refer-a-friend links (?ref=CODE), records the click once
 * per browser session/code, and persists the attribution through signup. This
 * is deliberately separate from partner /r/SIP-... referrals.
 */
export default function ConsumerReferralCapture() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = cleanCode(params.get('ref'));
    if (!code) return;

    localStorage.setItem(CODE_KEY, code);
    const sessionKey = `sip_consumer_referral_click_recorded_${code}`;
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');

    fetch(`${API_URL}/referrals/track/${encodeURIComponent(code)}/click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (data.clickId) localStorage.setItem(CLICK_KEY, data.clickId);
      })
      .catch(() => {
        // Attribution is helpful, never a reason to interrupt the visitor.
      });
  }, []);

  return null;
}

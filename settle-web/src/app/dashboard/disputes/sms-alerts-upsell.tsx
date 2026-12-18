'use client';

import { useEffect, useState } from 'react';
import { getAuthenticatedApi } from '../../../lib/api';
import DisputeProUpsell from '../../../components/DisputeProUpsell';
import { EmailVerificationPrompt } from '../../../components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequired } from '../../../lib/emailVerification';

type SmsAlertsStatus = {
  priceMonthly: number;
  includedWithPro?: boolean;
  stripePriceConfigured: boolean;
  telnyxConfigured: boolean;
  entitled: boolean;
  phoneVerified: boolean;
  accountPhone?: string | null;
  consentText: string;
  subscription?: {
    status: string;
    phone: string;
    alertsEnabled: boolean;
    consentAt?: string;
    optedOutAt?: string;
    startedAt?: string;
    canceledAt?: string;
    billingReviewNeeded?: boolean;
  } | null;
};

type Profile = {
  phone?: string;
  phoneVerified?: boolean;
};



export function SmsAlertsUpsell() {
  const [status, setStatus] = useState<SmsAlertsStatus | null>(null);
  const [proEntitled, setProEntitled] = useState<boolean | null>(null);
  const [hasDirectProSubscription, setHasDirectProSubscription] = useState(false);
  const [proViaMonitoring, setProViaMonitoring] = useState(false);
  const [noBillingAccount, setNoBillingAccount] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const api = getAuthenticatedApi();
    const [smsStatus, me, proStatus] = await Promise.all([
      api<SmsAlertsStatus>('/sms-alerts/status', { method: 'GET' }),
      api<Profile>('/auth/profile', { method: 'GET' }).catch(() => null),
      api<{ entitled?: boolean; entitledViaMonitoring?: boolean; status?: string | null }>('/dispute-pro/status', { method: 'GET' }).catch(() => null),
    ]);
    setStatus(smsStatus);
    setProEntitled(Boolean(proStatus?.entitled));
    setHasDirectProSubscription(Boolean(proStatus?.status));
    setProViaMonitoring(Boolean(proStatus?.entitledViaMonitoring));
    setProfile(me);
    setPhone((current) => current || smsStatus.subscription?.phone || me?.phone || '');
  };

  useEffect(() => {
    load()
      .catch((err) => setError(err instanceof Error ? err.message : 'SMS alert status is unavailable'))
      .finally(() => setLoading(false));
  }, []);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError('');
    setNotice('');
    setVerificationRequired(false);
    try {
      await fn();
      await load();
    } catch (err) {
      if (isEmailVerificationRequired(err)) {
        announceEmailVerificationRequired();
        setVerificationRequired(true);
      } else {
        setError(err instanceof Error ? err.message : 'Action failed');
      }
    } finally {
      setBusy('');
    }
  };

  const sendVerification = () => run('send-code', async () => {
    const api = getAuthenticatedApi();
    await api('/auth/profile', { method: 'PUT', body: JSON.stringify({ phone }) });
    const result = await api<{ message?: string; devCode?: string }>('/auth/phone/send-verification', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setOtpSent(true);
    setNotice(`${result.message || 'Verification code sent.'}${result.devCode ? ` Dev code: ${result.devCode}` : ''}`);
  });

  const verifyPhone = () => run('verify-phone', async () => {
    const api = getAuthenticatedApi();
    await api('/auth/phone/verify', { method: 'POST', body: JSON.stringify({ code: otpCode }) });
    setOtpSent(false);
    setOtpCode('');
    setNotice('Phone verified. You can activate alerts now.');
  });

  const checkout = () => run('checkout', async () => {
    const api = getAuthenticatedApi();
    const result = await api<{ url?: string; activated?: boolean }>('/sms-alerts/checkout', {
      method: 'POST',
      body: JSON.stringify({ phone, consent }),
    });
    if (result.activated) {
      setNotice('SMS deadline reminders are active — included with your Settle Pro membership.');
      return;
    }
    if (!result.url) throw new Error('Activation failed — no checkout URL or confirmation returned.');
    window.location.href = result.url;
  });

  const manageBilling = () => run('billing', async () => {
    const api = getAuthenticatedApi();
    try {
      const result = await api<{ url?: string }>('/stripe/billing-portal', { method: 'POST', body: JSON.stringify({}) });
      if (!result.url) throw new Error('Billing portal URL was not returned.');
      window.location.href = result.url;
    } catch (err) {
      // Pro-through-monitoring and comped members have no Stripe customer —
      // the portal 400s with "No billing account". That is not an error state
      // for them: there is simply no card billing to manage. Swap the button
      // for the honest explanation instead of a dead-end error.
      if (err instanceof Error && /no billing account/i.test(err.message)) {
        setNoBillingAccount(true);
        return;
      }
      throw err;
    }
  });

  const disableAlerts = () => run('disable', async () => {
    const api = getAuthenticatedApi();
    const result = await api<{ message?: string }>('/sms-alerts/disable', { method: 'POST', body: JSON.stringify({}) });
    setNotice(result.message || 'SMS alerts disabled.');
  });

  if (loading) {
    return <div className="mb-8 rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">Checking SMS alert availability...</div>;
  }

  if (!status) return null;

  if (status.entitled) {
    return (
      <section className="mb-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm dark:border-emerald-900 dark:bg-emerald-950/30">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">SMS dispute alerts active — included with Settle Pro</p>
            <h2 className="mt-1 font-semibold text-black dark:text-white">Deadline reminders go to {status.subscription?.phone || phone}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-700 dark:text-zinc-300">
              You receive factual reminders when a mailed round is recorded, when the bureau response window is close, and when it is time to check for a response. Alerts do not promise deletion, score changes, or any bureau outcome.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasDirectProSubscription && !noBillingAccount ? (
              <button onClick={manageBilling} disabled={busy === 'billing'} className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-800 dark:bg-zinc-950 dark:text-emerald-200 dark:hover:bg-emerald-950">
                {busy === 'billing' ? 'Opening...' : 'Manage billing'}
              </button>
            ) : null}
            <button onClick={disableAlerts} disabled={busy === 'disable'} className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-700 hover:bg-white disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900">
              {busy === 'disable' ? 'Pausing...' : 'Pause alerts'}
            </button>
          </div>
        </div>
        {noBillingAccount || (!hasDirectProSubscription && proViaMonitoring) ? (
          <p className="mt-3 text-sm text-emerald-800 dark:text-emerald-200">
            Your Pro access is included with your credit-monitoring membership — there is no separate card billing to manage here. Alerts stay active while your membership does.
          </p>
        ) : null}
        {error ? <p className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm text-emerald-800 dark:text-emerald-200">{notice}</p> : null}
      </section>
    );
  }

  const paidButDisabled = Boolean(
    status.subscription &&
      !status.subscription.alertsEnabled &&
      ['active', 'trialing'].includes(status.subscription.status),
  );
  if (paidButDisabled) {
    return (
      <section className="mb-8 rounded-xl border border-amber-200 bg-amber-50 p-5 shadow-sm dark:border-amber-900 dark:bg-amber-950/30">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">SMS alerts are off</p>
            <h2 className="mt-1 font-semibold text-black dark:text-white">Your paid SMS-alert subscription exists, but delivery is disabled</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-700 dark:text-zinc-300">
              Manage or cancel billing below. To receive alerts again, re-consent and resume in Settings → Notifications; do not buy a second subscription.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={manageBilling} disabled={busy === 'billing'} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-800 dark:bg-zinc-950 dark:text-amber-200 dark:hover:bg-amber-950">
              {busy === 'billing' ? 'Opening...' : 'Manage / cancel billing'}
            </button>
            <a href="/settings" className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-700 hover:bg-white dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900">Open settings</a>
          </div>
        </div>
        {error ? <p className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      </section>
    );
  }

  const unavailable = !status.telnyxConfigured;
  const verifiedForEnteredPhone = Boolean(profile?.phoneVerified && profile.phone && phone.replace(/\D/g, '').slice(-10) === profile.phone.replace(/\D/g, '').slice(-10));

  return (
    <section className="mb-8 rounded-xl border border-blue-200 bg-white p-5 shadow-sm dark:border-blue-900 dark:bg-zinc-900">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wide text-blue-600 dark:text-blue-300">Included with Settle Pro</p>
          <h2 className="mt-1 text-xl font-bold text-black dark:text-white">Never miss a bureau deadline</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Settle Pro members get SMS reminders when a round is marked mailed, when the bureau response window closes in 5 days or 1 day, and when it is time to check your mail or portal after the deadline — <strong className="text-zinc-900 dark:text-zinc-100">included at no extra charge</strong>.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
            <li>Deadline and status reminders only — no outcome or deletion promises.</li>
            <li>Included with Pro — no per-message or outcome-linked fee, ever.</li>
            <li>Reply STOP anytime; you can also manage billing in settings.</li>
          </ul>
        </div>

        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
          {proEntitled === false ? (
            <div className="rounded-lg bg-blue-50 p-4 text-sm dark:bg-blue-950/40">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">SMS reminders are a Settle Pro feature</p>
              <p className="mt-1 leading-6 text-zinc-600 dark:text-zinc-400">
                Pro is $19.99/mo flat and includes round 2+ escalation letters, the SI coach, lender matching, and these deadline reminders. It is also included at no extra charge when you enroll in credit monitoring through our partner.
              </p>
              <div className="mt-3">
                <DisputeProUpsell compact />
              </div>
            </div>
          ) : unavailable ? (
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              SMS alerts are not open for signup yet. The service configuration is incomplete, so activation is disabled rather than showing a broken flow.
            </div>
          ) : (
            <>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Mobile number for alerts
                <input
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setOtpSent(false); }}
                  placeholder="+1 555 123 4567"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </label>

              {verifiedForEnteredPhone ? (
                <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">This phone number is verified.</p>
              ) : (
                <div className="mt-3 rounded-lg bg-white p-3 text-sm dark:bg-zinc-900">
                  <p className="text-zinc-600 dark:text-zinc-400">Verify this number before activating alerts. We use the same Telnyx one-time-code flow as account security.</p>
                  {!otpSent ? (
                    <button onClick={sendVerification} disabled={!phone.trim() || busy === 'send-code'} className="mt-3 rounded-lg border border-blue-300 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950">
                      {busy === 'send-code' ? 'Sending...' : 'Text me a verification code'}
                    </button>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <input value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
                      <button onClick={verifyPhone} disabled={otpCode.length !== 6 || busy === 'verify-phone'} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                        {busy === 'verify-phone' ? 'Verifying...' : 'Verify'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <label className="mt-4 flex items-start gap-3 rounded-lg border border-zinc-200 bg-white p-3 text-sm leading-5 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 rounded border-zinc-300 text-blue-600" />
                <span>{status.consentText}</span>
              </label>

              <button
                onClick={checkout}
                disabled={!consent || !verifiedForEnteredPhone || busy === 'checkout'}
                className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === 'checkout' ? 'Activating...' : 'Activate SMS reminders — included with Pro'}
              </button>
              <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                Activation happens only after the phone is verified and the consent box is affirmatively checked. Consent is not required to use the free self-print dispute tools.
              </p>
            </>
          )}
          {verificationRequired ? <div className="mt-3"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div> : null}
          {error ? <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p> : null}
          {notice ? <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</p> : null}
        </div>
      </div>
    </section>
  );
}

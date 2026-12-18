'use client';

import { useEffect, useState } from 'react';
import { getAuthenticatedApi } from '../lib/api';
import { announceEmailVerificationRequired, isEmailVerificationRequired } from '../lib/emailVerification';
import { EmailVerificationPrompt } from './EmailVerification';

/**
 * Consumer acknowledgment gate ("no-lawsuit gate").
 *
 * Shown before first dispute-round letter generation (and once before a
 * first Sprint Mail purchase when not already signed). This is an
 * acknowledgment of FACTS — it contains no waiver of legal rights, no
 * arbitration language, and no outcome promise. Keep it that way.
 *
 * The canonical text is rendered from the server's status payload — the
 * server is the single source of truth and also composes the exact text
 * that goes on the immutable e-sign audit row.
 */

export interface AcknowledgmentStatus {
  signed: boolean;
  currentVersion: string;
  title: string;
  intro: string;
  statements: string[];
  closing: string;
  latest: {
    id: string;
    signerName: string;
    textVersion: string;
    signedAt: string;
    ipAddress?: string | null;
    documentText?: string | null;
    documentSha256?: string;
    auditSha256?: string;
    isCurrentVersion: boolean;
  } | null;
}

export async function fetchAcknowledgmentStatus(): Promise<AcknowledgmentStatus | null> {
  try {
    const api = getAuthenticatedApi();
    return await api<AcknowledgmentStatus>('/acknowledgments/status', { method: 'GET' });
  } catch {
    return null;
  }
}

interface Props {
  /** Called after the signature is recorded — the caller should seamlessly
   *  continue whatever the user was trying to do (e.g. generate the packet). */
  onSigned: () => void;
  /** Optional dismiss. When omitted there is no cancel path (hard gate). */
  onCancel?: () => void;
  /** Pre-fetched status, if the caller already loaded it. */
  initialStatus?: AcknowledgmentStatus | null;
}

const CHECKBOX_KEYS = [
  'checkboxSelfService',
  'checkboxNoGuarantee',
  'checkboxOwnReview',
  'checkboxFreeDisputeRight',
] as const;

type CheckboxKey = (typeof CHECKBOX_KEYS)[number];

export default function ConsumerAcknowledgment({ onSigned, onCancel, initialStatus }: Props) {
  const [status, setStatus] = useState<AcknowledgmentStatus | null>(initialStatus ?? null);
  const [loadError, setLoadError] = useState('');
  const [checked, setChecked] = useState<Record<CheckboxKey, boolean>>({
    checkboxSelfService: false,
    checkboxNoGuarantee: false,
    checkboxOwnReview: false,
    checkboxFreeDisputeRight: false,
  });
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);

  useEffect(() => {
    if (initialStatus) return;
    fetchAcknowledgmentStatus().then((result) => {
      if (result) setStatus(result);
      else setLoadError('Could not load the acknowledgment text. Check your connection and try again.');
    });
  }, [initialStatus]);

  const allChecked = CHECKBOX_KEYS.every((key) => checked[key]);
  const nameReady = fullName.trim().length >= 2 && /\s/.test(fullName.trim());

  const submit = async () => {
    if (!allChecked || !nameReady || busy) return;
    setBusy(true);
    setError('');
    setVerificationRequired(false);
    try {
      const api = getAuthenticatedApi();
      await api('/acknowledgments/sign', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          checkboxSelfService: checked.checkboxSelfService,
          checkboxNoGuarantee: checked.checkboxNoGuarantee,
          checkboxOwnReview: checked.checkboxOwnReview,
          checkboxFreeDisputeRight: checked.checkboxFreeDisputeRight,
        }),
      });
      onSigned();
    } catch (err) {
      if (isEmailVerificationRequired(err)) {
        announceEmailVerificationRequired();
        setVerificationRequired(true);
      } else {
        setError(err instanceof Error ? err.message : 'Could not record your acknowledgment');
      }
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:items-center">
      <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-zinc-950 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">One-time acknowledgment</p>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-black dark:text-white">
          {status?.title || 'Before you generate dispute letters'}
        </h2>
        <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          {status?.intro ||
            'Please read and acknowledge each statement below. Your acknowledgment is recorded with your typed name, the date and time, and your IP address, and is kept as a compliance record.'}
        </p>

        {loadError ? <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{loadError}</p> : null}

        <div className="mt-6 space-y-3">
          {(status?.statements || []).map((statement, index) => {
            const key = CHECKBOX_KEYS[index];
            if (!key) return null;
            return (
              <label
                key={key}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  checked[key]
                    ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/30'
                    : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked[key]}
                  onChange={(e) => setChecked({ ...checked, [key]: e.target.checked })}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-zinc-300 accent-emerald-600"
                />
                <span className="text-sm font-medium leading-6 text-zinc-800 dark:text-zinc-100">{statement}</span>
              </label>
            );
          })}
        </div>

        <p className="mt-5 rounded-lg bg-zinc-50 p-3 text-xs leading-5 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
          {status?.closing ||
            'This is an acknowledgment of facts only. It is not a contract, does not waive any of your legal rights, and does not obligate you to purchase anything.'}
        </p>

        <div className="mt-6">
          <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Type your full legal name as your signature
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="First and last name"
              autoComplete="name"
              className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
            />
          </label>
          <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            Recorded with a timestamp and your IP address as your electronic signature. You can view this record any time in Settings.
          </p>
        </div>

        {verificationRequired ? <div className="mt-4"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div> : null}
        {error ? <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            onClick={submit}
            disabled={!allChecked || !nameReady || busy || !status}
            className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Recording...' : 'Sign and continue'}
          </button>
          {onCancel ? (
            <button onClick={onCancel} disabled={busy} className="rounded-lg border border-zinc-300 px-5 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
              Not now
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

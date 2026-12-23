// Consumer acknowledgment — the no-lawsuit gate on dispute-letter generation.
// Server canonical: GET returns the exact text to render; POST records an
// immutable esign_signatures audit row. On a pre-deploy API the status route
// 404s — treated as "gate not deployed" so generate proceeds as before.

import { api } from './api';
import { AxiosError } from 'axios';

export interface AcknowledgmentStatus {
  signed: boolean;
  currentVersion: string;
  title: string;
  intro: string;
  statements: string[];
  closing: string;
  latest?: {
    signerName: string;
    textVersion: string;
    signedAt: string;
    ipAddress?: string;
  } | null;
}

/** null = endpoint not deployed yet (gate doesn't exist server-side). */
export async function fetchAcknowledgmentStatus(): Promise<AcknowledgmentStatus | null> {
  try {
    const res = await api.get<AcknowledgmentStatus>('/acknowledgments/status');
    return res.data || null;
  } catch (err) {
    if ((err as AxiosError)?.response?.status === 404) return null;
    throw err;
  }
}

export async function signAcknowledgment(
  fullName: string,
): Promise<AcknowledgmentStatus> {
  const res = await api.post<AcknowledgmentStatus>('/acknowledgments/sign', {
    fullName,
    checkboxSelfService: true,
    checkboxNoGuarantee: true,
    checkboxOwnReview: true,
    checkboxFreeDisputeRight: true,
  });
  return res.data;
}

export function isAckRequiredError(err: unknown): boolean {
  const e = err as AxiosError;
  const msg = (e?.response?.data as { message?: string })?.message || '';
  return e?.response?.status === 403 && msg.includes('acknowledgment_required');
}

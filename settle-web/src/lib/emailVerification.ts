export const EMAIL_VERIFICATION_REQUIRED = 'EMAIL_VERIFICATION_REQUIRED';
export const EMAIL_VERIFICATION_EVENT = 'sip-email-verification-required';
export const EMAIL_VERIFIED_EVENT = 'sip-email-verified';


export function isEmailVerificationRequiredPayload(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const body = data as { code?: unknown; message?: unknown };
  const nested = typeof body.message === 'object' && body.message !== null
    ? body.message as { code?: unknown }
    : undefined;
  return body.code === EMAIL_VERIFICATION_REQUIRED || nested?.code === EMAIL_VERIFICATION_REQUIRED;
}

export function isEmailVerificationRequired(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as {
    status?: number;
    message?: unknown;
    data?: {
      code?: unknown;
      message?: unknown;
    };
  };
  const nestedMessage = typeof candidate.data?.message === 'object' && candidate.data?.message !== null
    ? candidate.data.message as { code?: unknown }
    : undefined;
  return candidate.status === 403 && (
    candidate.data?.code === EMAIL_VERIFICATION_REQUIRED ||
    nestedMessage?.code === EMAIL_VERIFICATION_REQUIRED ||
    (typeof candidate.message === 'string' && candidate.message.includes(EMAIL_VERIFICATION_REQUIRED))
  );
}

export function announceEmailVerificationRequired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EMAIL_VERIFICATION_EVENT));
  }
}

export const CREDIT_TOOLS_ENTITLEMENT_REQUIRED = 'CREDIT_TOOLS_ENTITLEMENT_REQUIRED';

/**
 * Detects the credit-tools paywall 403 (docs/CREDIT_TOOLS_GATE.md). The SDK
 * error carries .status + .data = the response body, which is the unlock
 * payload itself — both paths, locked pricing, FTC disclosure. The wall UI
 * (DisputeProUpsell) renders the same two paths, so detection is all the
 * wiring a page needs.
 */
export function isCreditToolsEntitlementRequired(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as {
    status?: number;
    message?: unknown;
    data?: { code?: unknown; message?: unknown };
  };
  const nestedMessage = typeof candidate.data?.message === 'object' && candidate.data?.message !== null
    ? candidate.data.message as { code?: unknown }
    : undefined;
  return candidate.status === 403 && (
    candidate.data?.code === CREDIT_TOOLS_ENTITLEMENT_REQUIRED ||
    nestedMessage?.code === CREDIT_TOOLS_ENTITLEMENT_REQUIRED ||
    (typeof candidate.message === 'string' && candidate.message.includes(CREDIT_TOOLS_ENTITLEMENT_REQUIRED))
  );
}

function firstHeaderValue(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const first = raw?.split(',')[0]?.trim();
  return first || null;
}

/**
 * Client IP for audit logs and rate limiting behind cloudflared.
 * Cloudflare edge overwrites Cf-Connecting-IP with the visitor address;
 * X-Forwarded-For is the fallback for non-Cloudflare proxy paths.
 */
export function getClientIp(req: {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
}): string {
  return (
    firstHeaderValue(req.headers?.['cf-connecting-ip']) ||
    firstHeaderValue(req.headers?.['x-forwarded-for']) ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown'
  );
}

import { getClientIp } from './client-ip';

describe('getClientIp', () => {
  it('prefers the Cloudflare visitor IP', () => {
    expect(getClientIp({
      headers: {
        'cf-connecting-ip': '203.0.113.10',
        'x-forwarded-for': '198.51.100.2, 10.0.0.1',
      },
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
    } as any)).toBe('203.0.113.10');
  });

  it('uses the first forwarded address when Cloudflare is absent', () => {
    expect(getClientIp({
      headers: { 'x-forwarded-for': '198.51.100.2, 10.0.0.1' },
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
    } as any)).toBe('198.51.100.2');
  });

  it('falls back to the Express request IP', () => {
    expect(getClientIp({ headers: {}, ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' } } as any)).toBe('127.0.0.1');
  });
});

import { CreditToolsEntitlementGuard } from './credit-tools-entitlement.guard';
import { DisputeProService } from './dispute-pro.service';

function ctx(userId?: string) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: userId ? { sub: userId } : undefined }),
    }),
  } as any;
}

describe('CreditToolsEntitlementGuard', () => {
  const make = (entitled: boolean) => {
    const svc = { entitled: jest.fn().mockResolvedValue(entitled) } as unknown as DisputeProService;
    return new CreditToolsEntitlementGuard(svc);
  };

  it('passes entitled users through', async () => {
    await expect(make(true).canActivate(ctx('u1'))).resolves.toBe(true);
  });

  it('rejects unauthenticated requests', async () => {
    await expect(make(false).canActivate(ctx())).rejects.toMatchObject({
      response: expect.objectContaining({ message: 'Authentication required' }),
    });
  });

  it('denial payload IS the upsell: both paths, locked prices, FTC disclosure, free-tier framing', async () => {
    try {
      await make(false).canActivate(ctx('u1'));
      throw new Error('should have thrown');
    } catch (e: any) {
      const r = e.response;
      expect(r.code).toBe('CREDIT_TOOLS_ENTITLEMENT_REQUIRED');
      const ids = r.unlock.paths.map((p: any) => p.id);
      expect(ids).toEqual(['monitoring', 'subscription']);
      const mon = r.unlock.paths[0];
      expect(mon.disclosure).toMatch(/commission/i);
      expect(mon.disclosure).toMatch(/never costs you extra/i);
      const sub = r.unlock.paths[1];
      expect(sub.price).toContain('19.99');
      expect(sub.price).toMatch(/locked forever/i);
      expect(sub.detail).toContain('24.99');
      expect(sub.disclosure).toMatch(/No fee is contingent on bureau outcomes/i);
      expect(r.unlock.freeTier).toMatch(/free/i);
      expect(r.message.length).toBeGreaterThan(20);
    }
  });
});

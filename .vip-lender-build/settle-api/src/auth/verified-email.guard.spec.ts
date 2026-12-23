import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { ReportImportController } from '../report-import/report-import.controller';
import { DisputesController } from '../disputes/disputes.controller';

function contextFor(handler: Function, controller: object, emailVerified: boolean): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => ({ user: { sub: 'user-1', emailVerified } }),
    }),
  } as ExecutionContext;
}

describe('JwtAuthGuard verified-email enforcement', () => {
  let guard: JwtAuthGuard;

  beforeEach(() => {
    guard = new JwtAuthGuard(new Reflector());
  });

  it.each([
    ['report import parse', ReportImportController.prototype.parse, ReportImportController],
    ['report import confirm', ReportImportController.prototype.confirm, ReportImportController],
    ['dispute letter generation', DisputesController.prototype.generate, DisputesController],
  ])('rejects unverified users on %s with EMAIL_VERIFICATION_REQUIRED', (_label, handler, controller) => {
    try {
      guard.enforceVerifiedEmail(contextFor(handler, controller, false));
      throw new Error('expected guard to reject');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toEqual(
        expect.objectContaining({ code: 'EMAIL_VERIFICATION_REQUIRED', statusCode: 403 }),
      );
    }
  });

  it.each([
    ['report import parse', ReportImportController.prototype.parse, ReportImportController],
    ['dispute letter generation', DisputesController.prototype.generate, DisputesController],
  ])('allows verified users on %s', (_label, handler, controller) => {
    expect(guard.enforceVerifiedEmail(contextFor(handler, controller, true))).toBe(true);
  });

  it('leaves insensitive report-import status reads open to unverified users', () => {
    expect(
      guard.enforceVerifiedEmail(contextFor(ReportImportController.prototype.list, ReportImportController, false)),
    ).toBe(true);
  });
});

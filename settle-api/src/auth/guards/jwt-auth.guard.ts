import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { REQUIRES_VERIFIED_EMAIL_KEY } from '../requires-verified-email.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const authenticated = await super.canActivate(context);
    if (!authenticated) return false;

    return this.enforceVerifiedEmail(context);
  }

  /**
   * Separated from the Passport half so the deferred-verification policy can
   * be unit-tested against real controller metadata without mocking passport.
   */
  enforceVerifiedEmail(context: ExecutionContext): boolean {
    const requiresVerifiedEmail = this.reflector.getAllAndOverride<boolean>(
      REQUIRES_VERIFIED_EMAIL_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiresVerifiedEmail) return true;

    const request = context.switchToHttp().getRequest();
    if (request.user?.emailVerified === true) return true;

    throw new ForbiddenException({
      statusCode: 403,
      code: 'EMAIL_VERIFICATION_REQUIRED',
      message: 'Verify your email to continue. Enter the code we sent, or request a new one.',
    });
  }
}

import { SetMetadata } from '@nestjs/common';

export const REQUIRES_VERIFIED_EMAIL_KEY = 'requiresVerifiedEmail';

/**
 * Marks an endpoint as deferred-verification sensitive: ordinary JWT access
 * works immediately after registration, but this route requires the account
 * email to be verified first. Enforced by JwtAuthGuard so the metadata can be
 * placed on a handler without changing the existing guard stack.
 */
export const RequiresVerifiedEmail = () => SetMetadata(REQUIRES_VERIFIED_EMAIL_KEY, true);

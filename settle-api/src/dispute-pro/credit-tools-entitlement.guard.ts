import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { DisputeProService, DISPUTE_PRO_PRICE_MONTHLY, DISPUTE_PRO_STANDARD_PRICE_MONTHLY } from './dispute-pro.service';

/**
 * Credit-tools entitlement gate (docs/CREDIT_TOOLS_GATE.md — the locked
 * two-path design). Requires JwtAuthGuard first so req.user.sub exists.
 *
 * Non-entitled users never get a bare 403 — the response IS the upsell:
 * both unlock paths with the locked pricing and the FTC 255 disclosure the
 * monitoring path must carry. The web paywall renders this payload directly,
 * which keeps every surface's copy identical and centrally controlled.
 *
 * Positioning guardrails baked into the copy: DIY software tools, flat
 * monthly billing, cancel anytime, no outcome/score claims — the payload
 * is legal-reviewed language, do not editorialize it.
 */
@Injectable()
export class CreditToolsEntitlementGuard implements CanActivate {
  constructor(private readonly disputePro: DisputeProService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId: string | undefined = request.user?.sub;
    if (!userId) {
      throw new ForbiddenException('Authentication required');
    }

    if (await this.disputePro.entitled(userId)) return true;

    throw new HttpException(
      {
        statusCode: HttpStatus.FORBIDDEN,
        code: 'CREDIT_TOOLS_ENTITLEMENT_REQUIRED',
        error: 'credit_tools_entitlement_required',
        message:
          'Credit-powered tools unlock with credit monitoring or a Settle Pro subscription.',
        unlock: {
          paths: [
            {
              id: 'monitoring',
              label: 'Connect credit monitoring',
              price: 'Tools included',
              detail:
                'Enroll with our credit-monitoring partner and Pro is included — the membership powers your automatic monthly report refreshes.',
              disclosure:
                'We earn a commission when you enroll through our link — it never costs you extra.',
              actionUrl: '/dashboard/credit-monitoring',
            },
            {
              id: 'subscription',
              label: 'Settle Pro — bring your own reports',
              price: `$${DISPUTE_PRO_PRICE_MONTHLY}/mo founding rate — locked forever`,
              detail: `Flat monthly software subscription. Founding members keep $${DISPUTE_PRO_PRICE_MONTHLY}/mo for as long as they stay subscribed; the standard rate becomes $${DISPUTE_PRO_STANDARD_PRICE_MONTHLY}/mo when the founding window closes. Cancel anytime.`,
              disclosure:
                'Recurring monthly billing for DIY software tools. No fee is contingent on bureau outcomes or deletions.',
              actionUrl: '/dashboard/disputes?upgrade=pro',
            },
          ],
          freeTier:
            'Uploading and parsing your reports stays free — you can see what we find before deciding.',
        },
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

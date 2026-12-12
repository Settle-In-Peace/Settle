import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreditBureauService } from './credit-bureau.service';
import { StartEnrollmentDto } from './dto/start-enrollment.dto';
import { ConsumerPaymentDto } from './dto/payment.dto';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { IdiqPullService } from '../report-pull/idiq-pull.service';
import { ReportImportService } from '../report-import/report-import.service';

interface JwtUser {
  id: string;
  sub: string;
  email: string;
  role: string;
  firstName?: string;
  lastName?: string;
}

/**
 * Static consumer labels for the affiliate-account plan constants. The
 * vendor plan-details response carries pricing/terms only — no display
 * name — so these come from the vendor-documented offer text in
 * .devin/mfsn-api-reference.md (verified live 2026-12-03/04).
 */
const PLAN_LABELS: Record<string, { name: string; includes: string }> = {
  B01A0001: {
    name: '3-Bureau Credit Monitoring',
    includes:
      '3-bureau credit scores and report now, with a new 3-bureau report every month.',
  },
  B02A0001: {
    name: '3-Bureau Credit Monitoring — 7-Day Trial',
    includes:
      '3-bureau credit scores and report now, with a new 3-bureau report every month.',
  },
};

type VendorTerm = {
  amount?: number;
  org_amount?: number;
  discount?: number;
  installments?: number;
  allowed?: number;
  monthsCount?: number;
  trial_days?: number;
  initial_amount?: number;
};

/** Redirect target after the applicant consumes the vendor SMFA link.
 *  Points back at the enrollment wizard itself — its status-resume logic
 *  plus silent validate-link polling picks the flow up automatically,
 *  so the vendor round-trip becomes invisible. (The /enrolled page is
 *  the hosted-checkout attestation path, wrong experience for API users.) */
const ENROLLED_REDIRECT_URL =
  process.env.CREDIT_ENROLLMENT_REDIRECT_URL ||
  'https://settleinpeace.com/dashboard/credit/enroll';

/**
 * Consumer-facing credit-monitoring enrollment — the sibling of the
 * staff-only CreditBureauController. JWT-only: identity always comes from
 * the token, never the body. Vendor correlation identifiers are persisted
 * server-side (credit_monitor_enrollments.enrollment_state) so the client
 * never holds them. Card data is pass-through to the vendor and is never
 * logged or persisted here.
 */
@Controller('credit-enrollment')
@UseGuards(JwtAuthGuard)
export class ConsumerEnrollmentController {
  constructor(
    private creditBureau: CreditBureauService,
    @InjectRepository(CreditMonitorEnrollment)
    private enrollments: Repository<CreditMonitorEnrollment>,
    private idiqPull: IdiqPullService,
    private reportImport: ReportImportService,
  ) {}

  private userId(user: JwtUser): string {
    return user.id ?? user.sub;
  }

  private async getEnrollment(user: JwtUser): Promise<CreditMonitorEnrollment | null> {
    return this.enrollments.findOne({
      where: { userId: this.userId(user) },
      order: { createdAt: 'DESC' },
    });
  }

  private async requireState(user: JwtUser): Promise<CreditMonitorEnrollment> {
    const row = await this.getEnrollment(user);
    if (!row?.enrollmentState?.correlationId) {
      throw new BadRequestException(
        'No enrollment in progress — start enrollment first.',
      );
    }
    return row;
  }

  private async saveState(
    row: CreditMonitorEnrollment,
    patch: Partial<NonNullable<CreditMonitorEnrollment['enrollmentState']>>,
  ): Promise<void> {
    row.enrollmentState = {
      ...(row.enrollmentState ?? {}),
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.enrollments.save(row);
  }

  /**
   * Consumer-safe plan catalog. The vendor has no list endpoint — plan IDs
   * are affiliate-account constants, configurable via MFSN_PLAN_IDS
   * (comma-separated; sandbox defaults). Response shape verified live
   * against UAT 2026-12-04: details.details.{monthly,quarterly,halfyearly,
   * annually}.{amount,trial_days,initial_amount,discount,org_amount,...}.
   */
  /** Affiliate-hosted enrollment URLs keyed by planId — env MFSN_HOSTED_LINKS (JSON).
   *  Live production links that work while the API is still in sandbox review. */
  private get hostedLinks(): Record<string, string> {
    try {
      return JSON.parse(process.env.MFSN_HOSTED_LINKS || '{}') as Record<string, string>;
    } catch {
      return {};
    }
  }

  @Get('plans')
  async getPlans() {
    // IDIQ (IdentityIQ) hosted-enrollment catalog — active while MFSN production
    // access is pending. Plans are affiliate links with provider-side checkout;
    // pricing from the offercode landing page itself 2026-12-10: $1 for 7 days then $29.86/mo.
    if (process.env.IDIQ_HOSTED_ONLY === 'true') {
      const secureMaxUrl =
        process.env.IDIQ_SECUREMAX_URL ||
        'https://www.identityiq.com/securemax.aspx?offercode=4312955Z';
      return [
        {
          planId: 'idiq-securemax',
          provider: 'IdentityIQ',
          hostedOnly: true,
          name: 'Secure Max — 3-Bureau Monitoring',
          includes:
            'Monthly 3-bureau credit reports & scores, 3-bureau monitoring, score-change alerts, $1M stolen-funds reimbursement, dark-web monitoring.',
          terms: {
            monthly: {
              amount: 29.86,
              trialDays: 7,
              initialAmount: 1.0,
            },
          },
          hostedEnrollUrl: secureMaxUrl,
        },
        {
          planId: 'idiq-securepreferred',
          provider: 'IdentityIQ',
          hostedOnly: true,
          name: 'Secure Preferred — 3-Bureau Monitoring',
          includes:
            '3-bureau credit reports & scores, 3-bureau daily monitoring & alerts, dark-web monitoring, $1M identity-theft insurance.',
          terms: {
            monthly: {
              amount: 27.99,
              trialDays: 0,
              initialAmount: 27.99,
            },
          },
          hostedEnrollUrl:
            process.env.IDIQ_SECUREPREFERRED_URL ||
            'https://www.identityiq.com/sc-securepreferred.aspx?offercode=431287J1',
        },
      ];
    }

    const ids = (process.env.MFSN_PLAN_IDS || 'B01A0001,B02A0001')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const hosted = this.hostedLinks;
    const results = await Promise.allSettled(
      ids.map((id) => this.creditBureau.getPlanDetails(id)),
    );
    return results
      .map((r, i) => ({ r, planId: ids[i] }))
      .filter((x) => x.r.status === 'fulfilled')
      .map((x) => {
        const raw = (x.r as PromiseFulfilledResult<Record<string, unknown>>)
          .value as Record<string, unknown>;
        const details = (raw.details ?? {}) as Record<string, unknown>;
        const terms =
          (details.details as Record<string, VendorTerm> | undefined) ?? {};
        const outTerms: Record<string, unknown> = {};
        for (const term of ['monthly', 'quarterly', 'halfyearly', 'annually']) {
          const t = terms[term];
          if (!t || t.allowed === 0 || t.amount == null) continue;
          outTerms[term] = {
            amount: t.amount,
            orgAmount: t.org_amount,
            discount: t.discount,
            installments: t.installments,
            monthsCount: t.monthsCount,
            trialDays: t.trial_days ?? 0,
            initialAmount: t.initial_amount ?? t.amount,
          };
        }
        if (!Object.keys(outTerms).length) return null;
        const label = PLAN_LABELS[x.planId];
        return {
          planId: x.planId,
          name: label?.name ?? 'Credit Monitoring Membership',
          includes: label?.includes ?? 'Ongoing credit monitoring.',
          terms: outTerms,
          hostedEnrollUrl: hosted[x.planId],
        };
      })
      .filter(Boolean);
  }

  /**
   * Lifecycle status for page reloads mid-flow: consent state, wizard step,
   * plan, and (when enrolled at the vendor) the member status.
   */
  @Get('status')
  async status(@Req() req: { user: JwtUser }) {
    const row = await this.getEnrollment(req.user);
    const state = row?.enrollmentState ?? {};
    let member: unknown = null;
    if (row && row.provider === 'mfsn') {
      try {
        member = await this.creditBureau.checkMemberStatus(req.user.email);
      } catch {
        member = null; // not enrolled at the vendor yet — expected mid-flow
      }
    }
    return {
      consentRecorded: Boolean(row?.consent),
      enrollmentStatus: row?.status ?? 'unenrolled',
      step: state.step ?? null,
      planId: state.planId ?? null,
      decision: state.decision ?? null,
      error: state.error ?? null,
      member,
    };
  }

  @Get('member-status')
  async memberStatus(@Req() req: { user: JwtUser }) {
    const row = await this.getEnrollment(req.user);
    if (!row || row.provider !== 'mfsn') {
      // IDIQ hosted enrollment has no vendor status API — the honest answer
      // is our own ledger state. Verification happens via the partner-portal
      // conversion report reconciled against the enrollment subid.
      return {
        provider: row?.provider ?? null,
        active: row?.status === 'active',
        status: row?.status ?? 'unenrolled',
        step: row?.enrollmentState?.step ?? null,
        source: 'ledger',
      };
    }
    return this.creditBureau.checkMemberStatus(req.user.email);
  }

  /**
   * Hosted-only enrollment start (IDIQ). No identity payload — the vendor's
   * own checkout collects identity + payment. We mint the enrollment's
   * reconciliation subid (the enrollment row id) and append it to the
   * affiliate URL so partner-portal conversion reports can be matched back.
   */
  @Post('hosted-start')
  async hostedStart(
    @Req() req: { user: JwtUser },
    @Body() body: { planId?: string },
  ) {
    const row = await this.getEnrollment(req.user);
    if (!row?.consent) {
      throw new BadRequestException(
        'Monitoring consent is required before enrollment — review and accept the consent on the Credit Monitoring page first.',
      );
    }
    if (process.env.IDIQ_HOSTED_ONLY !== 'true') {
      throw new BadRequestException('Hosted enrollment is not enabled.');
    }
    const baseUrl =
      body?.planId === 'idiq-securepreferred'
        ? process.env.IDIQ_SECUREPREFERRED_URL ||
          'https://www.identityiq.com/sc-securepreferred.aspx?offercode=431287J1'
        : process.env.IDIQ_SECUREMAX_URL ||
          'https://www.identityiq.com/securemax.aspx?offercode=4312955Z';
    row.provider = 'idiq';
    if (row.status === 'unenrolled' || row.status === 'pending') {
      row.status = 'pending';
    }
    await this.enrollments.save(row);
    await this.saveState(row, {
      planId: body?.planId ?? 'idiq-securemax',
      step: 'hosted-redirect',
      error: undefined,
    });
    const subidParam = process.env.IDIQ_SUBID_PARAM || 'subid';
    const sep = baseUrl.includes('?') ? '&' : '?';
    const hostedEnrollUrl = `${baseUrl}${sep}${subidParam}=${row.id}`;
    return { hostedOnly: true, hostedEnrollUrl, enrollmentId: row.id };
  }

  /**
   * Self-attestation: the applicant believes they completed checkout on the
   * vendor site. Honest state machine — this marks pending-verification,
   * NOT active. Activation requires staff/automation reconciliation against
   * the partner-portal conversion report.
   */
  @Post('hosted-confirm')
  async hostedConfirm(@Req() req: { user: JwtUser }) {
    const row = await this.getEnrollment(req.user);
    if (!row || row.provider !== 'idiq') {
      throw new BadRequestException('No hosted enrollment in progress.');
    }
    await this.saveState(row, {
      step: 'pending-verification',
      attestedAt: new Date().toISOString(),
    });
    return {
      status: 'pending-verification',
      message:
        'Thank you — your enrollment is being verified against our partner report. This usually completes within one business day.',
    };
  }

  /**
   * Active verification for hosted enrollees — replaces the passive
   * business-day reconciliation. A successful member-portal login is
   * cryptographic-grade proof of an active membership (you cannot log in
   * without one), so instead of attesting and waiting, the member supplies
   * the portal credentials they just created at checkout. The credentials
   * are used once, in memory, never stored or logged; the pull both
   * verifies membership AND lands the first report in the dispute
   * workspace in the same step. Flips the enrollment active immediately.
   */
  @Post('hosted-verify')
  async hostedVerify(
    @Req() req: { user: JwtUser },
    @Body() body: { username?: string; password?: string; consent?: boolean },
  ) {
    if (!body?.consent) {
      throw new BadRequestException('Consent is required — you must authorize the one-time access.');
    }
    if (!body?.username?.trim() || !body?.password) {
      throw new BadRequestException('Member username and password are required.');
    }
    const row = await this.getEnrollment(req.user);
    if (!row || row.provider !== 'idiq') {
      throw new BadRequestException('No hosted enrollment in progress.');
    }

    // A successful pull is the verification — a dead membership cannot log in.
    const { text } = await this.idiqPull.pullReportText(
      body.username.trim(),
      body.password,
    );
    // Nothing below this line may reference the credentials.

    const parsed = await this.reportImport.parse(this.userId(req.user), text, 'merged');

    row.status = 'active';
    await this.enrollments.save(row);
    await this.saveState(row, {
      step: 'completed',
      attestedAt: new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
      verifyMethod: 'portal-pull',
    });

    return {
      status: 'active',
      report: { ...parsed, source: 'idiq-pull' },
      message:
        'Membership verified — monitoring is active and your first report is in your workspace.',
    };
  }

  /** Step 1 — DIT identity verification. Email identity comes from the JWT. */
  @Post('start')
  async start(
    @Req() req: { user: JwtUser },
    @Body() dto: StartEnrollmentDto,
  ) {
    const row = await this.getEnrollment(req.user);
    if (!row?.consent) {
      throw new BadRequestException(
        'Monitoring consent is required before enrollment — review and accept the consent on the Credit Monitoring page first.',
      );
    }
    try {
      const out = (await this.creditBureau.startEnrollment({
        ...dto,
        email: req.user.email,
      })) as unknown as Record<string, unknown>;
      const correlationId = String(
        out.correlationId ?? out.correlation_id ?? '',
      );
      const subjectIdentifier = String(
        out.subjectIdentifier ?? out.subject_identifier ?? '',
      );
      await this.saveState(row, {
        correlationId,
        subjectIdentifier,
        planId: dto.planId,
        step: 'started',
        decision: out.decision ? String(out.decision) : undefined,
        error: undefined,
      });
      return out;
    } catch (err) {
      await this.saveState(row, {
        step: 'failed',
        error: err instanceof Error ? err.message : 'enrollment start failed',
      });
      throw err;
    }
  }

  /** Step 2 — send the SMFA verification link. Identifiers are server-side. */
  @Post('send-link')
  async sendLink(
    @Req() req: { user: JwtUser },
    @Body() body: { subjectType?: 'Email' | 'MDN' },
  ) {
    const row = await this.requireState(req.user);
    const state = row.enrollmentState!;
    const out = await this.creditBureau.sendEnrollmentLink({
      correlationId: state.correlationId!,
      subjectIdentifier: state.subjectIdentifier ?? '',
      subjectType: body?.subjectType ?? 'Email',
      redirectUrl: ENROLLED_REDIRECT_URL,
    });
    await this.saveState(row, { step: 'link-sent' });
    return out;
  }

  /** Step 3 — confirm the applicant consumed the SMFA link. */
  @Post('validate-link')
  async validateLink(@Req() req: { user: JwtUser }) {
    const row = await this.requireState(req.user);
    const out = await this.creditBureau.validateEnrollmentLink(
      row.enrollmentState!.correlationId!,
    );
    await this.saveState(row, { step: 'validated' });
    return out;
  }

  /** Step 4 — complete enrollment, creating the vendor member account. */
  @Post('complete')
  async complete(@Req() req: { user: JwtUser }) {
    const row = await this.requireState(req.user);
    const out = await this.creditBureau.completeEnrollment(
      row.enrollmentState!.correlationId!,
    );
    await this.saveState(row, { step: 'completed' });
    return out;
  }

  /**
   * Step 5 — card payment. Card data is pass-through only: never logged,
   * never persisted. correlationId is server-side; member names fall back
   * to the account profile.
   */
  @Post('payment')
  async payment(
    @Req() req: { user: JwtUser },
    @Body() dto: ConsumerPaymentDto,
  ) {
    const row = await this.requireState(req.user);
    try {
      const out = await this.creditBureau.submitEnrollmentPayment({
        correlationId: row.enrollmentState!.correlationId!,
        firstName: dto.firstName || req.user.firstName || '',
        lastName: dto.lastName || req.user.lastName || '',
        cardNumber: dto.cardNumber,
        cvv: dto.cvv,
        billingZip: dto.billingZip,
        expiryMonth: dto.expiryMonth,
        expiryYear: dto.expiryYear,
        term: dto.term,
        installment: dto.installment,
      });
      await this.saveState(row, { step: 'payment-submitted', error: undefined });
      return out;
    } catch (err) {
      await this.saveState(row, {
        step: 'failed',
        error:
          err instanceof Error ? err.message : 'payment submission failed',
      });
      throw err;
    }
  }
}

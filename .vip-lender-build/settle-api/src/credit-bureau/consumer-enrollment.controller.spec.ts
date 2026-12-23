import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConsumerEnrollmentController } from './consumer-enrollment.controller';
import { CreditBureauService } from './credit-bureau.service';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';

const USER = {
  id: 'user-1',
  sub: 'user-1',
  email: 'consumer@example.com',
  role: 'customer',
  firstName: 'Jane',
  lastName: 'Doe',
};

/** Real vendor plan-details shape, captured live against UAT 2026-12-04. */
function vendorPlanDetails(amount: number, trialDays: number, initialAmount: number) {
  return {
    success: true,
    message: 'Plan details fetched successfully.',
    details: {
      status: true,
      details: {
        monthly: {
          plan: 'monthly',
          amount,
          installments: 1,
          discount: 0,
          org_amount: amount,
          allowed: 1,
          monthsCount: 1,
          trial_days: trialDays,
          initial_amount: initialAmount,
        },
        quarterly: {
          plan: 'quarterly',
          amount: amount * 2.7,
          installments: 1,
          discount: 10,
          org_amount: amount * 3,
          allowed: 1,
          monthsCount: 3,
          trial_days: trialDays,
          initial_amount: initialAmount,
        },
      },
    },
  };
}

describe('ConsumerEnrollmentController', () => {
  let controller: ConsumerEnrollmentController;
  let service: jest.Mocked<CreditBureauService>;
  let rows: CreditMonitorEnrollment[];
  let repo: {
    findOne: jest.Mock;
    save: jest.Mock;
  };

  beforeEach(async () => {
    rows = [
      {
        id: 'enr-1',
        userId: 'user-1',
        memberEmail: 'consumer@example.com',
        provider: 'mfsn',
        status: 'pending',
        consent: { grantedAt: new Date().toISOString(), method: 'web_form' },
      } as CreditMonitorEnrollment,
    ];
    repo = {
      findOne: jest.fn(async ({ where }: { where: { userId: string } }) =>
        rows.find((r) => r.userId === where.userId) ?? null,
      ),
      save: jest.fn(async (row: CreditMonitorEnrollment) => row),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [ConsumerEnrollmentController],
      providers: [
        {
          provide: CreditBureauService,
          useValue: {
            getPlanDetails: jest.fn(),
            startEnrollment: jest.fn(),
            sendEnrollmentLink: jest.fn(),
            validateEnrollmentLink: jest.fn(),
            completeEnrollment: jest.fn(),
            submitEnrollmentPayment: jest.fn(),
            checkMemberStatus: jest.fn(),
          },
        },
        { provide: getRepositoryToken(CreditMonitorEnrollment), useValue: repo },
      ],
    }).compile();
    controller = moduleRef.get(ConsumerEnrollmentController);
    service = moduleRef.get(CreditBureauService);
  });

  describe('GET /plans', () => {
    const originalHostedDisabled = process.env.MFSN_HOSTED_DISABLED;

    afterEach(() => {
      if (originalHostedDisabled === undefined) {
        delete process.env.MFSN_HOSTED_DISABLED;
      } else {
        process.env.MFSN_HOSTED_DISABLED = originalHostedDisabled;
      }
    });

    it('serves the hosted no-trial catalog while vendor production access is pending', async () => {
      delete process.env.MFSN_HOSTED_DISABLED;
      const plans = (await controller.getPlans()) as unknown as any[];
      expect(plans).toHaveLength(3);
      expect(service.getPlanDetails).not.toHaveBeenCalled();
      expect(plans.map((p) => p.planId)).toEqual(['B02C8932', 'B01C8932', 'B03C8932']);
      expect(plans.every((p) => p.hostedOnly)).toBe(true);
      expect(plans[0].hostedEnrollUrl).toContain('/enroll/B02C8932');
      expect(plans[0].terms.monthly).toEqual({ amount: 29.9, trialDays: 0, initialAmount: 29.9 });
      // consumer-safe: no raw nested vendor payload leaks
      expect(JSON.stringify(plans)).not.toContain('dueDate');
    });

    it('normalizes the real vendor nested shape into consumer-safe terms when hosted checkout is disabled', async () => {
      process.env.MFSN_HOSTED_DISABLED = 'true';
      (service.getPlanDetails as jest.Mock).mockImplementation(
        async (id: string) =>
          id === 'B02A0001'
            ? vendorPlanDetails(29.9, 7, 1)
            : vendorPlanDetails(39.9, 0, 39.9),
      );
      const plans = (await controller.getPlans()) as unknown as any[];
      expect(plans).toHaveLength(2);
      const trial = plans.find((p) => p.planId === 'B02A0001');
      expect(trial.terms.monthly.amount).toBe(29.9);
      expect(trial.terms.monthly.trialDays).toBe(7);
      expect(trial.terms.monthly.initialAmount).toBe(1);
      expect(trial.name).toContain('Trial');
      const standard = plans.find((p) => p.planId === 'B01A0001');
      expect(standard.terms.monthly.amount).toBe(39.9);
      expect(standard.terms.monthly.trialDays).toBe(0);
      expect(standard.name).not.toContain('Trial');
      expect(JSON.stringify(plans)).not.toContain('dueDate');
    });

    it('skips plans whose upstream call fails instead of failing the catalog', async () => {
      process.env.MFSN_HOSTED_DISABLED = 'true';
      (service.getPlanDetails as jest.Mock).mockImplementation(
        async (id: string) => {
          if (id === 'B01A0001') throw new Error('upstream down');
          return vendorPlanDetails(29.9, 7, 1);
        },
      );
      const plans = (await controller.getPlans()) as unknown as any[];
      expect(plans).toHaveLength(1);
      expect(plans[0].planId).toBe('B02A0001');
    });
  });

  describe('POST /start', () => {
    const dto: any = {
      firstName: 'Jane',
      lastName: 'Doe',
      addressLine1: '1 Main St',
      city: 'Austin',
      region: 'TX',
      postalCode: '78701',
      dob: '01/01/1990',
      ssn: '123456789',
      number: '5125550100',
      email: 'attacker-controlled@example.com',
      consentURL: 'https://settleinpeace.com/dashboard/credit/enroll',
      planId: 'B02A0001',
      password: 'member-pass-123',
    };

    it('overrides body email with the JWT identity and persists vendor identifiers server-side', async () => {
      (service.startEnrollment as jest.Mock).mockResolvedValue({
        correlationId: 'corr-1',
        subjectIdentifier: 'subj-1',
        decision: 'Approve',
      });
      await controller.start({ user: USER } as any, dto);
      const call = (service.startEnrollment as jest.Mock).mock.calls[0][0];
      expect(call.email).toBe('consumer@example.com');
      expect(repo.save).toHaveBeenCalled();
      const saved = repo.save.mock.calls[0][0] as CreditMonitorEnrollment;
      expect(saved.enrollmentState?.correlationId).toBe('corr-1');
      expect(saved.enrollmentState?.step).toBe('started');
    });

    it('rejects when monitoring consent has not been recorded', async () => {
      rows[0].consent = undefined as any;
      await expect(
        controller.start({ user: USER } as any, dto),
      ).rejects.toThrow(BadRequestException);
      expect(service.startEnrollment as jest.Mock).not.toHaveBeenCalled();
    });
  });

  describe('lifecycle steps use server-side correlationId', () => {
    beforeEach(() => {
      rows[0].enrollmentState = {
        correlationId: 'corr-1',
        subjectIdentifier: 'subj-1',
        planId: 'B02A0001',
        step: 'started',
      };
    });

    it('send-link reads state, fixes the redirect URL server-side', async () => {
      (service.sendEnrollmentLink as jest.Mock).mockResolvedValue({ ok: true });
      await controller.sendLink({ user: USER } as any, { subjectType: 'Email' });
      const call = (service.sendEnrollmentLink as jest.Mock).mock.calls[0][0];
      expect(call.correlationId).toBe('corr-1');
      expect(call.redirectUrl).toContain('/dashboard/credit/enroll');
      expect(call.redirectUrl).not.toContain('/enrolled');
    });

    it('validate-link and complete use the stored correlationId', async () => {
      (service.validateEnrollmentLink as jest.Mock).mockResolvedValue({});
      (service.completeEnrollment as jest.Mock).mockResolvedValue({});
      await controller.validateLink({ user: USER } as any);
      await controller.complete({ user: USER } as any);
      expect(
        (service.validateEnrollmentLink as jest.Mock).mock.calls[0][0],
      ).toBe('corr-1');
      expect(
        (service.completeEnrollment as jest.Mock).mock.calls[0][0],
      ).toBe('corr-1');
    });

    it('payment merges server-side correlationId and never requires it in the body', async () => {
      (service.submitEnrollmentPayment as jest.Mock).mockResolvedValue({
        success: true,
      });
      await controller.payment({ user: USER } as any, {
        cardNumber: '4111111111111111',
        cvv: '123',
        billingZip: '78701',
        expiryMonth: 12,
        expiryYear: 2028,
        term: 'monthly',
        installment: false,
      } as any);
      const call = (service.submitEnrollmentPayment as jest.Mock).mock
        .calls[0][0];
      expect(call.correlationId).toBe('corr-1');
      expect(call.firstName).toBe('Jane');
      expect(call.installment).toBe(false);
    });

    it('rejects lifecycle steps when no enrollment is in progress', async () => {
      rows[0].enrollmentState = undefined;
      await expect(
        controller.validateLink({ user: USER } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('hosted enrollment handoff', () => {
    it('persists the hosted provider and lifecycle step before returning the vendor URL', async () => {
      const out = (await controller.hostedStart({ user: USER } as any, {
        planId: 'B02C8932',
      })) as any;
      expect(out.hostedEnrollUrl).toContain('/enroll/B02C8932');
      expect(repo.save).toHaveBeenCalled();
      const saved = repo.save.mock.calls[repo.save.mock.calls.length - 1]?.[0] as CreditMonitorEnrollment;
      expect(saved.provider).toBe('mfsn');
      expect(saved.enrollmentState?.planId).toBe('B02C8932');
      expect(saved.enrollmentState?.step).toBe('hosted-started');
    });

    it('accepts the MFSN self-attestation after a hosted start', async () => {
      await controller.hostedStart({ user: USER } as any, { planId: 'B02C8932' });
      const out = (await controller.hostedConfirm({ user: USER } as any)) as any;
      expect(out.status).toBe('pending-verification');
      const saved = repo.save.mock.calls[repo.save.mock.calls.length - 1]?.[0] as CreditMonitorEnrollment;
      expect(saved.enrollmentState?.step).toBe('pending-verification');
      expect(saved.enrollmentState?.attestedAt).toBeTruthy();
    });

    it('rejects unknown hosted plan ids instead of silently falling back to a different offer', async () => {
      await expect(
        controller.hostedStart({ user: USER } as any, { planId: 'bogus-plan' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('GET /status', () => {
    it('reports consent + step for mid-flow reloads', async () => {
      rows[0].enrollmentState = {
        correlationId: 'corr-1',
        step: 'link-sent',
        planId: 'B02A0001',
      };
      (service.checkMemberStatus as jest.Mock).mockRejectedValue(
        new Error('not found'),
      );
      const out = (await controller.status({ user: USER } as any)) as any;
      expect(out.consentRecorded).toBe(true);
      expect(out.step).toBe('link-sent');
      expect(out.planId).toBe('B02A0001');
      expect(out.member).toBeNull();
    });
  });

});

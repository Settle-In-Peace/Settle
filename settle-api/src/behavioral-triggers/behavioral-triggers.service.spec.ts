import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BehavioralTriggersService,
  EligibilityInput,
  MAX_ATTEMPTS,
  milestoneEligible,
  reengagementEligible,
  stallNudgeEligible,
} from './behavioral-triggers.service';
import { BehavioralEmailLog } from '../entities/behavioral-email-log.entity';
import { EmailService } from '../email/email.service';
import { behavioralEmail } from './behavioral-triggers.templates';

const NOW = new Date('2026-12-18T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 60 * 60 * 1000);
const daysAgo = (d: number) => hoursAgo(d * 24);

const base = (overrides: Partial<EligibilityInput> = {}): EligibilityInput => ({
  registeredAt: daysAgo(2),
  hasImport: false,
  hasSuccessfulParse: false,
  lastActivityAt: null,
  firstSuccessfulParseAt: null,
  sentCount: 0,
  attemptCount: 0,
  ...overrides,
});

describe('stall nudge eligibility', () => {
  it('qualifies a user registered 24h+ ago with no import', () => {
    expect(stallNudgeEligible(base({ registeredAt: hoursAgo(25) }), NOW)).toBe(true);
    expect(stallNudgeEligible(base({ registeredAt: daysAgo(7) }), NOW)).toBe(true);
  });

  it('rejects users younger than 24h', () => {
    expect(stallNudgeEligible(base({ registeredAt: hoursAgo(23) }), NOW)).toBe(false);
    expect(stallNudgeEligible(base({ registeredAt: hoursAgo(1) }), NOW)).toBe(false);
  });

  it('rejects users older than 30 days (stale registrations are not nudged)', () => {
    expect(stallNudgeEligible(base({ registeredAt: daysAgo(31) }), NOW)).toBe(false);
  });

  it('rejects users who already imported any report', () => {
    expect(stallNudgeEligible(base({ hasImport: true }), NOW)).toBe(false);
  });

  it('never fires twice — a prior sent row blocks forever', () => {
    expect(stallNudgeEligible(base({ sentCount: 1, attemptCount: 1 }), NOW)).toBe(false);
  });

  it('allows retry after failure but bounds attempts', () => {
    expect(stallNudgeEligible(base({ sentCount: 0, attemptCount: 1 }), NOW)).toBe(true);
    expect(stallNudgeEligible(base({ sentCount: 0, attemptCount: MAX_ATTEMPTS }), NOW)).toBe(false);
  });
});

describe('re-engagement eligibility', () => {
  it('qualifies an activated user idle 7+ days', () => {
    expect(
      reengagementEligible(
        base({ hasSuccessfulParse: true, lastActivityAt: daysAgo(8) }),
        NOW,
      ),
    ).toBe(true);
  });

  it('rejects users who never successfully parsed a report', () => {
    expect(
      reengagementEligible(base({ hasImport: true, lastActivityAt: daysAgo(30) }), NOW),
    ).toBe(false);
  });

  it('rejects users active within the last 7 days', () => {
    expect(
      reengagementEligible(
        base({ hasSuccessfulParse: true, lastActivityAt: daysAgo(6) }),
        NOW,
      ),
    ).toBe(false);
    expect(
      reengagementEligible(
        base({ hasSuccessfulParse: true, lastActivityAt: hoursAgo(2) }),
        NOW,
      ),
    ).toBe(false);
  });

  it('falls back to registration date when no activity rows exist', () => {
    expect(
      reengagementEligible(
        base({
          hasSuccessfulParse: true,
          lastActivityAt: null,
          registeredAt: daysAgo(10),
        }),
        NOW,
      ),
    ).toBe(true);
    expect(
      reengagementEligible(
        base({
          hasSuccessfulParse: true,
          lastActivityAt: null,
          registeredAt: daysAgo(3),
        }),
        NOW,
      ),
    ).toBe(false);
  });

  it('at most once per 30 days — a send inside the window blocks', () => {
    expect(
      reengagementEligible(
        base({
          hasSuccessfulParse: true,
          lastActivityAt: daysAgo(60),
          sentCount: 1,
          attemptCount: 1,
        }),
        NOW,
      ),
    ).toBe(false);
  });

  it('bounds retry attempts within the window', () => {
    expect(
      reengagementEligible(
        base({
          hasSuccessfulParse: true,
          lastActivityAt: daysAgo(60),
          sentCount: 0,
          attemptCount: MAX_ATTEMPTS,
        }),
        NOW,
      ),
    ).toBe(false);
  });
});

describe('milestone congrats eligibility', () => {
  it('qualifies a user whose first successful parse is recent', () => {
    expect(
      milestoneEligible(base({ firstSuccessfulParseAt: hoursAgo(2) }), NOW),
    ).toBe(true);
  });

  it('rejects when the first parse is older than the freshness window', () => {
    expect(
      milestoneEligible(base({ firstSuccessfulParseAt: hoursAgo(13) }), NOW),
    ).toBe(false);
    expect(
      milestoneEligible(base({ firstSuccessfulParseAt: daysAgo(5) }), NOW),
    ).toBe(false);
  });

  it('rejects users with no successful parse', () => {
    expect(milestoneEligible(base(), NOW)).toBe(false);
  });

  it('never fires twice', () => {
    expect(
      milestoneEligible(
        base({ firstSuccessfulParseAt: hoursAgo(1), sentCount: 1, attemptCount: 1 }),
        NOW,
      ),
    ).toBe(false);
  });

  it('bounds retries', () => {
    expect(
      milestoneEligible(
        base({ firstSuccessfulParseAt: hoursAgo(1), attemptCount: MAX_ATTEMPTS }),
        NOW,
      ),
    ).toBe(false);
  });
});

describe('email copy', () => {
  it('is team-voiced — no founder names, no first-person singular signoff', () => {
    for (const trigger of ['stall_nudge', 'reengagement', 'milestone_congrats'] as const) {
      const { text, subject } = behavioralEmail(trigger, 'Sam');
      expect(text).toContain('The Settle In Peace Team');
      expect(text).not.toMatch(/Obdul|Reid/);
      expect(text).not.toMatch(/\nI[,'\s]/); // no first-person singular lines
      expect(subject.length).toBeGreaterThan(5);
    }
  });

  it('carries the CAN-SPAM mailing address and opt-out path', () => {
    for (const trigger of ['stall_nudge', 'reengagement', 'milestone_congrats'] as const) {
      const { text } = behavioralEmail(trigger, 'Sam');
      expect(text).toContain('Burbank, CA 91502');
      expect(text).toMatch(/turn off\s*\n?account emails/i);
    }
  });

  it('points each trigger at one concrete next step', () => {
    expect(behavioralEmail('stall_nudge').text).toContain('/dashboard/import');
    expect(behavioralEmail('reengagement').text).toContain('/dashboard/disputes');
    expect(behavioralEmail('milestone_congrats').text).toContain('/dashboard/disputes');
  });

  it('falls back to a generic greeting when no first name', () => {
    expect(behavioralEmail('stall_nudge', null).text).toContain('Hi there,');
    expect(behavioralEmail('stall_nudge', 'Sam').text).toContain('Hi Sam,');
  });
});

describe('BehavioralTriggersService batch behavior', () => {
  let service: BehavioralTriggersService;
  let logsRepo: { manager: { query: jest.Mock }; insert: jest.Mock };
  let email: { sendPlainTextEmail: jest.Mock };

  beforeEach(async () => {
    logsRepo = { manager: { query: jest.fn() }, insert: jest.fn(async () => ({})) };
    email = { sendPlainTextEmail: jest.fn(async () => true) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        BehavioralTriggersService,
        { provide: getRepositoryToken(BehavioralEmailLog), useValue: logsRepo },
        { provide: EmailService, useValue: email },
      ],
    }).compile();
    service = moduleRef.get(BehavioralTriggersService);
  });

  it('sends to each eligible user and writes a sent log row', async () => {
    logsRepo.manager.query.mockResolvedValue([
      { id: 'u1', email: 'a@x.com', firstName: 'A' },
      { id: 'u2', email: 'b@x.com', firstName: null },
    ]);
    const sent = await service.scanStallNudge();
    expect(sent).toBe(2);
    expect(email.sendPlainTextEmail).toHaveBeenCalledTimes(2);
    expect(logsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', trigger: 'stall_nudge', status: 'sent' }),
    );
  });

  it('isolates per-user failures — one bad send does not stop the batch', async () => {
    logsRepo.manager.query.mockResolvedValue([
      { id: 'u1', email: 'a@x.com', firstName: 'A' },
      { id: 'u2', email: 'b@x.com', firstName: 'B' },
    ]);
    email.sendPlainTextEmail
      .mockRejectedValueOnce(new Error('resend down'))
      .mockResolvedValueOnce(true);
    const sent = await service.scanStallNudge();
    expect(sent).toBe(1);
    expect(logsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', status: 'failed' }),
    );
    expect(logsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u2', status: 'sent' }),
    );
  });

  it('records a failed log row when the email service returns false (retry next sweep)', async () => {
    logsRepo.manager.query.mockResolvedValue([{ id: 'u1', email: 'a@x.com', firstName: 'A' }]);
    email.sendPlainTextEmail.mockResolvedValue(false);
    const sent = await service.scanStallNudge();
    expect(sent).toBe(0);
    expect(logsRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed' }),
    );
  });

  it('dry-run mode sends nothing and writes no log rows', async () => {
    process.env.BEHAVIORAL_TRIGGERS_DRY_RUN = 'true';
    try {
      logsRepo.manager.query.mockResolvedValue([{ id: 'u1', email: 'a@x.com', firstName: 'A' }]);
      const sent = await service.scanStallNudge();
      expect(sent).toBe(0);
      expect(email.sendPlainTextEmail).not.toHaveBeenCalled();
      expect(logsRepo.insert).not.toHaveBeenCalled();
    } finally {
      delete process.env.BEHAVIORAL_TRIGGERS_DRY_RUN;
    }
  });

  it('a failing scan never throws out of the sweep (fail-open)', async () => {
    logsRepo.manager.query.mockRejectedValue(new Error('db exploded'));
    await expect(service.sweep()).resolves.toBeUndefined();
  });
});

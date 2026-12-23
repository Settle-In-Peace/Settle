import { BadRequestException, NotFoundException } from '@nestjs/common';

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
}));

import { CreditMonitoringService } from './credit-monitoring.service';
import { CreditMonitorEnrollment } from './entities/credit-monitor-enrollment.entity';

function enrollmentFixture(overrides: Partial<CreditMonitorEnrollment> = {}) {
  return {
    id: 'enr-1',
    userId: 'user-1',
    memberEmail: 'consumer@example.com',
    provider: 'mfsn',
    status: 'active',
    consent: {
      grantedAt: '2026-12-01T00:00:00.000Z',
      method: 'web_form',
    },
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    ...overrides,
  } as CreditMonitorEnrollment;
}

describe('CreditMonitoringService cancellation', () => {
  let enrollments: { findOne: jest.Mock; save: jest.Mock };
  let creditBureau: { getStatus: jest.Mock; getMemberReport: jest.Mock };
  let service: CreditMonitoringService;
  let row: CreditMonitorEnrollment;

  beforeEach(() => {
    row = enrollmentFixture();
    enrollments = {
      findOne: jest.fn(async ({ where }: { where: { userId?: string; id?: string } }) => {
        if (where.userId && row.userId !== where.userId) return null;
        if (where.id && row.id !== where.id) return null;
        return row;
      }),
      save: jest.fn(async (value: CreditMonitorEnrollment) => value),
    };
    creditBureau = {
      getStatus: jest.fn(() => ({ configured: true })),
      getMemberReport: jest.fn(),
    };
    service = new CreditMonitoringService(
      enrollments as never,
      {} as never,
      {} as never,
      {} as never,
      creditBureau as never,
      { get: jest.fn() } as never,
      { recordProgressEvent: jest.fn() } as never,
    );
  });

  it('revokes consent evidence and stops future Settle-initiated pulls', async () => {
    const result = await service.cancelForMonitoring('user-1', {
      ipAddress: '203.0.113.10',
      userAgent: 'jest',
    });

    expect(row.status).toBe('cancelled');
    expect(row.consent.revokedAt).toBeTruthy();
    expect(row.consent.revocationIpAddress).toBe('203.0.113.10');
    expect(enrollments.save).toHaveBeenCalledWith(row);
    expect(result.enrollment.status).toBe('cancelled');
    expect(result.enrollment.consentRevokedAt).toBeTruthy();
    expect(result.message).toContain('does not cancel');

    await expect(service.refreshEnrollment(row.id)).rejects.toBeInstanceOf(BadRequestException);
    expect(creditBureau.getMemberReport).not.toHaveBeenCalled();
  });

  it('does not require provider configuration to honor a cancellation', async () => {
    creditBureau.getStatus.mockReturnValue({ configured: false });

    const result = await service.cancelForMonitoring('user-1', {});

    expect(result.enrollment.status).toBe('cancelled');
  });

  it('is idempotent for an already-cancelled enrollment', async () => {
    row.status = 'cancelled';
    row.consent.revokedAt = '2026-12-10T00:00:00.000Z';

    const result = await service.cancelForMonitoring('user-1', {});

    expect(result.enrollment.status).toBe('cancelled');
    expect(row.consent.revokedAt).toBe('2026-12-10T00:00:00.000Z');
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it('fails closed when the user has no enrollment', async () => {
    enrollments.findOne.mockResolvedValue(null);

    await expect(service.cancelForMonitoring('missing-user', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

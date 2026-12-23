import { BadRequestException } from '@nestjs/common';
import { CoachingService } from './coaching.service';

describe('coaching calculators', () => {
  const service = Object.create(CoachingService.prototype) as CoachingService;

  it.each([
    [35.99, 'healthy'],
    [36, 'manageable'],
    [42, 'manageable'],
    [43, 'high'],
    [49, 'high'],
    [50, 'critical'],
  ])('uses the shared DTI category boundary at %i%: %s', (ratio, expected) => {
    const result = service.calculateDebtToIncome(5000, (ratio / 100) * 5000);
    expect(result.category).toBe(expected);
  });

  it.each([NaN, Infinity, -Infinity])('rejects a non-finite DTI income: %s', (income) => {
    expect(() => service.calculateDebtToIncome(income, 100)).toThrow(BadRequestException);
  });

  it('rejects non-finite payoff inputs instead of emitting misleading output', () => {
    expect(() => service.calculateDebtPayoff('user', NaN, 100, 10)).toThrow(BadRequestException);
    expect(() => service.calculateDebtPayoff('user', 1000, Infinity, 10)).toThrow(BadRequestException);
    expect(() => service.calculateDebtPayoff('user', 1000, 100, NaN)).toThrow(BadRequestException);
  });
});

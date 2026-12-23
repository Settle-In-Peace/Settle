import { BadRequestException } from '@nestjs/common';
import { generateSettlementOfferLetter, settlementMath, SettlementLetterInput } from './settlement-letters.service';

const baseIdentity = {
  fullName: 'Jordan Test Consumer',
  addressLine1: '123 Main St Apt 4',
  cityStateZip: 'Rancho Cucamonga, CA 91730',
  email: 'jordan@example.com',
};

function baseInput(overrides: Partial<SettlementLetterInput> = {}): SettlementLetterInput {
  return {
    identity: baseIdentity,
    creditorName: 'Midland Credit Management',
    recipientAddress: 'P.O. Box 939069\nSan Diego, CA 92193',
    accountLast4: '1234',
    balance: 5000,
    offerPercent: 40,
    structure: 'lump_sum',
    variant: 'standard',
    ...overrides,
  };
}

describe('settlementMath', () => {
  it('computes offer and forgiven amounts', () => {
    const math = settlementMath(5000, 40, 'lump_sum');
    expect(math.offerAmount).toBe(2000);
    expect(math.forgivenAmount).toBe(3000);
  });

  it('rounds to cents', () => {
    const math = settlementMath(3333.33, 33, 'lump_sum');
    expect(math.offerAmount).toBe(1100);
    expect(math.forgivenAmount).toBeCloseTo(2233.33, 2);
  });

  it('never produces negative forgiven amounts at 100%', () => {
    const math = settlementMath(1000, 100, 'lump_sum');
    expect(math.forgivenAmount).toBe(0);
  });

  it('computes monthly payment for payment plans', () => {
    const math = settlementMath(5000, 50, 'payment_plan', 5);
    expect(math.offerAmount).toBe(2500);
    expect(math.monthlyPayment).toBe(500);
    expect(math.months).toBe(5);
  });

  it('rejects out-of-range percents', () => {
    expect(() => settlementMath(5000, 0, 'lump_sum')).toThrow(BadRequestException);
    expect(() => settlementMath(5000, 101, 'lump_sum')).toThrow(BadRequestException);
  });

  it('rejects payment plans without valid months', () => {
    expect(() => settlementMath(5000, 50, 'payment_plan')).toThrow(BadRequestException);
    expect(() => settlementMath(5000, 50, 'payment_plan', 0)).toThrow(BadRequestException);
    expect(() => settlementMath(5000, 50, 'payment_plan', 61)).toThrow(BadRequestException);
  });
});

describe('generateSettlementOfferLetter', () => {
  it('writes in the consumer first person with the consumer as signer', () => {
    const letter = generateSettlementOfferLetter(baseInput());
    expect(letter).toContain('I am making you a settlement offer on my own initiative');
    expect(letter).toContain('I am writing about');
    expect(letter.trimEnd().endsWith('consider consulting a licensed attorney or a qualified professional before sending.') || letter.includes('Sincerely,')).toBe(true);
    expect(letter).toContain('Sincerely,\n\nJordan Test Consumer');
    // Sender block is the consumer's own address.
    expect(letter.startsWith('Jordan Test Consumer\n123 Main St Apt 4')).toBe(true);
  });

  it('includes the lump-sum offer amount and percent', () => {
    const letter = generateSettlementOfferLetter(baseInput());
    expect(letter).toContain('$2,000.00');
    expect(letter).toContain('40% of the current balance');
    expect(letter).toContain('lump-sum payment');
  });

  it('renders payment-plan structure with monthly amounts', () => {
    const letter = generateSettlementOfferLetter(baseInput({ structure: 'payment_plan', paymentPlanMonths: 4, offerPercent: 50 }));
    expect(letter).toContain('$2,500.00');
    expect(letter).toContain('4 monthly payments');
    expect(letter).toContain('$625.00');
    expect(letter).not.toContain('lump-sum');
  });

  it('demands written confirmation before any payment', () => {
    const letter = generateSettlementOfferLetter(baseInput());
    expect(letter).toContain('written agreement on company letterhead');
    expect(letter).toContain('I will not make any payment until I have received and reviewed the written terms');
    expect(letter).toContain('I will not rely on any verbal statement');
  });

  it('disclaims liability and preserves rights', () => {
    const letter = generateSettlementOfferLetter(baseInput());
    expect(letter).toContain('Without admitting liability');
    expect(letter).toContain('without waiving any rights or defenses');
    expect(letter).toContain('It is not an admission that the amount claimed is correct');
  });

  it('frames pay-for-delete strictly as a request the furnisher may decline', () => {
    const letter = generateSettlementOfferLetter(baseInput({ variant: 'pay_for_delete' }));
    expect(letter).toContain('I also request that you agree in writing');
    expect(letter).toContain('you are under no obligation to agree to deletion');
    expect(letter).not.toMatch(/you must delete/i);
    expect(letter).not.toMatch(/required to delete/i);
  });

  it('omits deletion language in the standard variant', () => {
    const letter = generateSettlementOfferLetter(baseInput({ variant: 'standard' }));
    expect(letter).not.toContain('deletion of the tradeline');
  });

  it('inserts hardship context verbatim when provided', () => {
    const letter = generateSettlementOfferLetter(baseInput({ hardshipContext: 'I lost my job in March and my income dropped by half' }));
    expect(letter).toContain('By way of context for my offer: I lost my job in March and my income dropped by half.');
  });

  it('never contains outcome promises or agency framing', () => {
    for (const variant of ['standard', 'pay_for_delete'] as const) {
      const letter = generateSettlementOfferLetter(baseInput({ variant }));
      expect(letter).not.toMatch(/\bwe negotiate\b/i);
      expect(letter).not.toMatch(/\bour negotiators\b/i);
      expect(letter).not.toMatch(/guarantee/i);
      expect(letter).not.toMatch(/must accept/i);
      expect(letter).not.toMatch(/will be deleted/i);
    }
  });

  it('keeps educational framing in the removable footer', () => {
    const letter = generateSettlementOfferLetter(baseInput());
    expect(letter).toContain('educational software output, not legal advice');
    expect(letter).toContain('A creditor or collector does not have to accept your offer');
    expect(letter).toContain('REMOVE THIS FOOTER BEFORE MAILING');
  });

  it('requires consumer identity', () => {
    expect(() => generateSettlementOfferLetter(baseInput({ identity: { ...baseIdentity, fullName: '' } }))).toThrow(BadRequestException);
    expect(() => generateSettlementOfferLetter(baseInput({ identity: { ...baseIdentity, addressLine1: '' } }))).toThrow(BadRequestException);
  });

  it('falls back to a verify-before-mailing address placeholder', () => {
    const letter = generateSettlementOfferLetter(baseInput({ recipientAddress: null }));
    expect(letter).toContain('verify before mailing');
  });

  it('references the account by last4', () => {
    const letter = generateSettlementOfferLetter(baseInput());
    expect(letter).toContain('account ending in 1234');
  });
});

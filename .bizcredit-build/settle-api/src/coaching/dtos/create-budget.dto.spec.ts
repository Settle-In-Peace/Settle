import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateBudgetDto } from './create-budget.dto';

describe('CreateBudgetDto', () => {
  async function validatePayload(payload: unknown) {
    return validate(plainToInstance(CreateBudgetDto, payload), {
      whitelist: true,
    });
  }

  it('rejects expense rows without a name instead of violating the database constraint', async () => {
    const errors = await validatePayload({
      monthlyIncome: 5000,
      expenses: [{ amount: 500, category: 'other' }],
    });
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects negative expense amounts', async () => {
    const errors = await validatePayload({
      monthlyIncome: 5000,
      expenses: [{ name: 'Rent', amount: -1, category: 'housing' }],
    });
    expect(errors.length).toBeGreaterThan(0);
  });

  it('accepts a valid budget', async () => {
    const errors = await validatePayload({
      monthlyIncome: 5000,
      expenses: [{ name: 'Rent', amount: 1500.25, category: 'housing', recurring: true }],
    });
    expect(errors).toEqual([]);
  });
});

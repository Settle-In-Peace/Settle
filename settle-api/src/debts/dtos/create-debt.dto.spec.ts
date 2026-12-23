import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateDebtDto, DebtType } from './create-debt.dto';

describe('CreateDebtDto', () => {
  it('accepts collection accounts used by the consumer apps', async () => {
    const dto = plainToInstance(CreateDebtDto, {
      creditor: 'Collection Agency',
      balance: 1200,
      type: DebtType.COLLECTIONS,
    });
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('rejects unknown types with a useful validation message', async () => {
    const dto = plainToInstance(CreateDebtDto, {
      creditor: 'Creditor',
      balance: 100,
      type: 'crypto',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].constraints?.isEnum).toContain('collections');
  });
});

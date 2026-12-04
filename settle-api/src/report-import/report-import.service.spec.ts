import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ReportImportService } from './report-import.service';
import { ReportImport } from './entities/report-import.entity';
import { Debt } from '../entities/debt.entity';
import { LlmClientService, LlmUpstreamError } from '../ai/llm-client.service';

const repo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((x) => x),
  save: jest.fn(async (x) => ({ id: 'imp-1', ...x })),
});

describe('ReportImportService', () => {
  let service: ReportImportService;
  let importsRepo: ReturnType<typeof repo>;
  let debtsRepo: ReturnType<typeof repo>;
  let llm: { chatJson: jest.Mock };

  beforeEach(async () => {
    importsRepo = repo();
    debtsRepo = repo();
    llm = { chatJson: jest.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        ReportImportService,
        { provide: getRepositoryToken(ReportImport), useValue: importsRepo },
        { provide: getRepositoryToken(Debt), useValue: debtsRepo },
        { provide: LlmClientService, useValue: llm },
      ],
    }).compile();
    service = moduleRef.get(ReportImportService);
  });

  it('rejects too-short text', async () => {
    await expect(service.parse('u1', 'tiny')).rejects.toThrow(BadRequestException);
  });

  it('parses tradelines via llm and stores record', async () => {
    llm.chatJson.mockResolvedValue({
      bureau: 'experian',
      tradelines: [
        { creditor: 'CAPITAL ONE', accountType: 'credit card', balance: 4500, originalAmount: null, status: 'charge-off', paymentStatus: null, accountNumberMasked: '****8100', dateOpened: null, lastPaymentDate: null, monthlyPayment: null },
        { creditor: 'X', accountType: 'other', balance: null, originalAmount: null, status: null, paymentStatus: null, accountNumberMasked: null, dateOpened: null, lastPaymentDate: null, monthlyPayment: null },
      ],
    });
    const out = await service.parse('u1', 'x'.repeat(500));
    expect(out.bureau).toBe('experian');
    expect(out.tradelines).toHaveLength(1); // len-1 creditor noise filtered out
  });

  it('uses the long extraction timeout for report parsing', async () => {
    llm.chatJson.mockResolvedValue({
      bureau: 'experian',
      tradelines: [{ creditor: 'ABC BANK', accountType: 'credit card', balance: 1, originalAmount: null, status: null, paymentStatus: null, accountNumberMasked: null, dateOpened: null, lastPaymentDate: null, monthlyPayment: null }],
    });
    await service.parse('u1', 'x'.repeat(500));
    expect(llm.chatJson.mock.calls[0][1]).toMatchObject({ timeoutMs: 60000, providerHint: 'gemini-free' });
  });

  it('maps LLM infrastructure failure to 503 instead of blaming the report', async () => {
    llm.chatJson.mockRejectedValue(new LlmUpstreamError('LLM upstream error: HTTP 502', 502));
    await expect(service.parse('u1', 'x'.repeat(500))).rejects.toThrow(ServiceUnavailableException);
  });

  it('filters single-char creditor noise', async () => {
    llm.chatJson.mockResolvedValue({
      bureau: 'experian',
      tradelines: [
        { creditor: 'X', accountType: 'other', balance: 1, originalAmount: null, status: null, paymentStatus: null, accountNumberMasked: null, dateOpened: null, lastPaymentDate: null, monthlyPayment: null },
      ],
    });
    await expect(service.parse('u1', 'x'.repeat(500))).rejects.toThrow(BadRequestException);
  });

  it('throws when llm returns no tradelines', async () => {
    llm.chatJson.mockResolvedValue(null);
    await expect(service.parse('u1', 'x'.repeat(500))).rejects.toThrow(BadRequestException);
  });

  it('truncates input to 50k chars', async () => {
    llm.chatJson.mockResolvedValue({ bureau: 'unknown', tradelines: [{ creditor: 'ABC BANK', accountType: 'credit card', balance: 1, originalAmount: null, status: null, paymentStatus: null, accountNumberMasked: null, dateOpened: null, lastPaymentDate: null, monthlyPayment: null }] });
    const out = await service.parse('u1', 'x'.repeat(60000));
    expect(out.truncated).toBe(true);
  });

  it('confirm creates debts and skips duplicates with balance refresh', async () => {
    importsRepo.findOne.mockResolvedValue({ id: 'imp-1', userId: 'u1', bureau: 'experian', tradelines: [], status: 'parsed' });
    debtsRepo.find.mockResolvedValue([{ id: 'd1', creditor: 'Capital One', balance: 100 }]);
    const out = await service.confirm('u1', 'imp-1', [
      { creditor: 'Capital One', accountType: 'credit card', balance: 200 },
      { creditor: 'Spectrum', accountType: 'utility', balance: 350 },
    ]);
    expect(out.created).toBe(1);
    expect(out.skipped).toEqual(['Capital One']);
  });

  it('confirm throws NotFound for wrong user', async () => {
    importsRepo.findOne.mockResolvedValue(null);
    await expect(service.confirm('u1', 'nope', [{ creditor: 'A', accountType: 'other' }])).rejects.toThrow(NotFoundException);
  });

  it('maps collection accounts to credit_card type', async () => {
    importsRepo.findOne.mockResolvedValue({ id: 'imp-1', userId: 'u1', bureau: 'experian', tradelines: [], status: 'parsed' });
    debtsRepo.find.mockResolvedValue([]);
    await service.confirm('u1', 'imp-1', [{ creditor: 'Midland', accountType: 'collection', balance: 900 }]);
    const saved = debtsRepo.save.mock.calls.flat().find((d: any) => d.creditor === 'Midland') as any;
    expect(saved.type).toBe('credit_card');
    expect(saved.status).toBe('active');
  });
});

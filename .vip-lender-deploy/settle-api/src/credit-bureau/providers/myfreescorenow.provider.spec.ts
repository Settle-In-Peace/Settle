import { ConfigService } from '@nestjs/config';
import {
  MfsnNotConfiguredError,
  MfsnUpstreamError,
  MyFreeScoreNowProvider,
} from './myfreescorenow.provider';
import {
  CreditPullType,
  CreditReportProduct,
  CreditPullRequest,
} from '../credit-provider.interface';

const SAMPLE_REQUEST: CreditPullRequest = {
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane.doe@example.com', // reports are keyed by enrolled member email
  pullType: CreditPullType.SOFT,
  product: CreditReportProduct.CREDIT_SNAPSHOT,
  permissiblePurpose: 'account_review',
  consent: { grantedAt: new Date('2026-01-01T00:00:00Z'), method: 'web_form' },
};

function makeConfig(overrides: Record<string, unknown> = {}): ConfigService {
  const values: Record<string, unknown> = {
    MFSN_API_BASE_URL: 'https://uat-api.myfreescorenow.com',
    MFSN_API_USER: 'sandbox-user',
    MFSN_API_PASSWORD: 'sandbox-pass',
    MFSN_TIMEOUT_MS: 5000,
    MFSN_MAX_RETRIES: 1,
    ...overrides,
  };
  return { get: (key: string, def?: unknown) => values[key] ?? def } as any;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('MyFreeScoreNowProvider', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as any;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('reports unconfigured when credentials are missing', () => {
    const provider = new MyFreeScoreNowProvider(
      makeConfig({ MFSN_API_USER: undefined, MFSN_API_EMAIL: undefined }),
    );
    expect(provider.isConfigured()).toBe(false);
  });

  it('throws MfsnNotConfiguredError instead of calling fetch', async () => {
    const provider = new MyFreeScoreNowProvider(
      makeConfig({ MFSN_API_USER: '', MFSN_API_EMAIL: '', MFSN_API_PASSWORD: '' }),
    );
    await expect(provider.authenticate()).rejects.toBeInstanceOf(
      MfsnNotConfiguredError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts MFSN_API_EMAIL as fallback for the API user', () => {
    const provider = new MyFreeScoreNowProvider(
      makeConfig({ MFSN_API_USER: '', MFSN_API_EMAIL: 'legacy-user' }),
    );
    expect(provider.isConfigured()).toBe(true);
  });

  it('authenticates and caches the token', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ success: true, message: 'ok', token: 'tok-1' }),
    );
    const provider = new MyFreeScoreNowProvider(makeConfig());

    const t1 = await provider.authenticate();
    const t2 = await provider.authenticate();

    expect(t1).toBe('tok-1');
    expect(t2).toBe('tok-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // credentials go in the request body — never the URL
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://uat-api.myfreescorenow.com/api/auth/login');
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'sandbox-user',
      password: 'sandbox-pass',
    });
  });

  it('fails closed on 4xx — no retry', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'bad request' }, 422));
    const provider = new MyFreeScoreNowProvider(makeConfig());

    await expect(provider.authenticate()).rejects.toMatchObject({
      name: 'MfsnUpstreamError',
      status: 422,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1); // no retry on 4xx
  });

  it('retries on 5xx then succeeds', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: 'boom' }, 502))
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-2' }),
      );
    const provider = new MyFreeScoreNowProvider(makeConfig());

    await expect(provider.authenticate()).resolves.toBe('tok-2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('normalizes the real vendor 1B shape (scoreData + reportData)', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-3' }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Report retrieved',
          scoreData: { score: 712, generatedDate: '2026-01-15' },
          reportData: {
            inquires: 2,
            publicRecords: 0,
            collectionCount: 1,
            chargeOffCount: 0,
            totalNeagtiveItems: 1,
            creditAvailable: 4200,
          },
          isEligibleJson: null,
        }),
      );

    const provider = new MyFreeScoreNowProvider(makeConfig());
    const result = await provider.pullCredit(SAMPLE_REQUEST);

    expect(result.scores).toEqual([{ bureau: 'unknown', score: 712 }]);
    expect(result.reportDate).toBe('2026-01-15');
    // 1B carries counts only — no item-level tradelines/inquiries
    expect(result.tradelines).toEqual([]);
    expect(result.rawResponse.reportData.collectionCount).toBe(1);

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(
      'https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/getOneBReport',
    );
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer tok-3',
    );
    const payload = JSON.parse(init.body as string);
    expect(payload).toEqual({ email: 'jane.doe@example.com' });
  });

  it('normalizes the real vendor 3B shape (data.providerViews)', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-3b' }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'ok',
          data: {
            id: 'rep-9',
            reportType: '3B',
            generatedDate: 1768000000,
            providerViews: [
              {
                provider: 'Experian',
                summary: {
                  creditScore: {
                    score: 701,
                    provider: 'Experian',
                    scoreRanges: [],
                    scoreReasons: [],
                  },
                },
                revolvingAccounts: [
                  {
                    accountName: 'ACME Card',
                    accountNumber: '****1234',
                    accountStatus: 'Open',
                    accountType: 'Revolving',
                    balanceAmount: { amount: 1200, currency: 'USD' },
                    creditLimitAmount: { amount: 5000, currency: 'USD' },
                    monthlyPayment: { amount: 45, currency: 'USD' },
                    dateOpened: 1600000000,
                    reportedDate: 1767000000,
                    isNegative: false,
                    late30Count: 0,
                  },
                ],
                installmentAccounts: [],
                mortgageAccounts: null,
                otherAccounts: null,
                collections: [
                  {
                    accountName: 'COLLECTIONS R US',
                    accountNumber: '****99',
                    accountStatus: 'Collection',
                    balanceAmount: { amount: 300, currency: 'USD' },
                  },
                ],
                inquiries: [
                  { creditorName: 'BANK CO', inquiryDate: 1766000000 },
                ],
                publicRecords: null,
              },
              {
                provider: 'TransUnion',
                summary: { creditScore: { score: 690 } },
                revolvingAccounts: [],
                inquiries: null,
              },
            ],
          },
        }),
      );

    const provider = new MyFreeScoreNowProvider(
      makeConfig({ MFSN_CLIENT_TOKEN: 'ctok' }),
    );
    const result = await provider.pullCredit({
      ...SAMPLE_REQUEST,
      product: CreditReportProduct.THREE_B_REPORT,
    });

    expect(result.providerRequestId).toBe('rep-9');
    expect(result.scores).toHaveLength(2);
    expect(result.scores[0]).toMatchObject({ bureau: 'experian', score: 701 });
    expect(result.scores[1]).toMatchObject({ bureau: 'transunion', score: 690 });
    // 1 revolving + 1 collection tradeline
    expect(result.tradelines).toHaveLength(2);
    expect(result.tradelines[0]).toMatchObject({
      creditorName: 'ACME Card',
      balance: 1200,
      creditLimit: 5000,
      monthlyPayment: 45,
      isCollection: false,
    });
    expect(result.tradelines[1]).toMatchObject({
      creditorName: 'COLLECTIONS R US',
      isCollection: true,
    });
    expect(result.inquiries[0].creditorName).toBe('BANK CO');
    expect(result.reportDate).toMatch(/^2026-01/);

    // fetch-3B-json must use form-data encoding per vendor docs
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://uat-api.myfreescorenow.com/api/auth/fetch-3B-json');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe(
      'application/x-www-form-urlencoded',
    );
    const params = new URLSearchParams(init.body as string);
    expect(params.get('email')).toBe('jane.doe@example.com');
    expect(params.get('client_token')).toBe('ctok');
  });

  it('still normalizes legacy/generic shapes as a fallback', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-3x' }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          requestId: 'req-1',
          bureaus: [{ bureau: 'Experian', score: 712, scoreModel: 'VantageScore 3.0' }],
          tradelines: [{ creditorName: 'ACME Card', balance: 1200 }],
          inquiries: [],
          publicRecords: [],
          warnings: [],
        }),
      );

    const provider = new MyFreeScoreNowProvider(makeConfig());
    const result = await provider.pullCredit(SAMPLE_REQUEST);

    expect(result.providerRequestId).toBe('req-1');
    expect(result.scores[0]).toMatchObject({ bureau: 'experian', score: 712 });
    expect(result.tradelines[0].creditorName).toBe('ACME Card');
  });

  it('re-authenticates once when the cached token is rejected (401)', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'stale-tok' }),
      )
      .mockResolvedValueOnce(jsonResponse({ message: 'unauthorized' }, 401))
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'fresh-tok' }),
      )
      .mockResolvedValueOnce(jsonResponse({ requestId: 'req-2', bureaus: [] }));

    const provider = new MyFreeScoreNowProvider(makeConfig());
    const result = await provider.pullCredit(SAMPLE_REQUEST);

    expect(result.providerRequestId).toBe('req-2');
    const [, retryInit] = fetchMock.mock.calls[3];
    expect(
      (retryInit.headers as Record<string, string>).Authorization,
    ).toBe('Bearer fresh-tok');
  });

  it('startEnrollment posts to the member segment and returns correlationId + decision', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-4' }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'DIT verification completed',
          correlationId: 'corr-1',
          decision: 'Approve',
        }),
      );

    const provider = new MyFreeScoreNowProvider(makeConfig());
    const result = await provider.startEnrollment({
      firstName: 'Test',
      lastName: 'Member',
      addressLine1: '1 Main St',
      city: 'Austin',
      region: 'TX',
      postalCode: '78701',
      dob: '01/01/1980',
      ssn: '666000001',
      number: '5125550100',
      email: 'member@example.com',
      consentURL: 'https://settleinpeace.com/consent',
      planId: 'B01A0001',
      password: 'TestPass@1',
    });

    expect(result.correlationId).toBe('corr-1');
    expect(result.decision).toBe('Approve');

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(
      'https://uat-api.myfreescorenow.com/api/auth/enrollment/member/start-enroll',
    );
    const payload = JSON.parse(init.body as string);
    expect(payload.type).toBe('member');
    expect(payload.planId).toBe('B01A0001');
  });

  it('enrollment steps hit the product-specific segment', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-5' }),
      )
      .mockImplementation(async () => jsonResponse({ success: true }));

    const provider = new MyFreeScoreNowProvider(makeConfig());
    await provider.sendEnrollmentLink(
      'corr-9',
      { subjectIdentifier: 'm@example.com', redirectUrl: 'https://x.com/v' },
      'funding',
    );
    await provider.validateEnrollmentLink('corr-9', 'funding');
    await provider.completeEnrollment('corr-9', 'funding');

    const urls = fetchMock.mock.calls.slice(1).map((c) => c[0]);
    expect(urls).toEqual([
      'https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/send-link',
      'https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/validate-link',
      'https://uat-api.myfreescorenow.com/api/auth/enrollment/funding/enroll',
    ]);
  });

  it('3B reports require MFSN_CLIENT_TOKEN', async () => {
    const provider = new MyFreeScoreNowProvider(makeConfig());
    await expect(provider.getMember3BReport('m@example.com')).rejects.toThrow(
      MfsnNotConfiguredError,
    );
    // error message should name the missing client token, not just API creds
    await expect(
      provider.getMember3BReport('m@example.com'),
    ).rejects.toThrow(/MFSN_CLIENT_TOKEN/);
  });

  it('sendEnrollmentLink passes subjectType MDN through to the vendor payload', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-6' }),
      )
      .mockImplementation(async () => jsonResponse({ success: true }));

    const provider = new MyFreeScoreNowProvider(makeConfig());
    await provider.sendEnrollmentLink(
      'corr-1',
      {
        subjectIdentifier: '5125550100',
        subjectType: 'MDN',
        redirectUrl: 'https://x.com/v',
      },
      'member',
    );

    const payload = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(payload.subjectType).toBe('MDN');
  });

  it('submitPayment posts vendor-documented term + boolean installment', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-7' }),
      )
      .mockImplementation(async () => jsonResponse({ status: true }));

    const provider = new MyFreeScoreNowProvider(makeConfig());
    await provider.submitPayment(
      {
        correlationId: 'corr-1',
        firstName: 'Test',
        lastName: 'Member',
        cardNumber: '4111111111111111',
        cvv: '123',
        billingZip: '78701',
        expiryMonth: 1,
        expiryYear: 2030,
        term: 'annually',
        installment: false,
      },
      'credit',
    );

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(
      'https://uat-api.myfreescorenow.com/api/auth/enrollment/credit/payment',
    );
    const payload = JSON.parse(init.body as string);
    expect(payload.term).toBe('annually');
    expect(payload.installment).toBe(false);
  });

  it('3B status/refresh/history endpoints hit the documented member paths', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-8' }),
      )
      .mockImplementation(async () => jsonResponse({ success: true }));

    const provider = new MyFreeScoreNowProvider(
      makeConfig({ MFSN_CLIENT_TOKEN: 'ctok' }),
    );
    await provider.getMember3BStatus('m@example.com');
    await provider.refreshMember3BReport('m@example.com');
    await provider.getMember3BHistory('m@example.com');

    const urls = fetchMock.mock.calls.slice(1).map((c) => c[0]);
    expect(urls).toEqual([
      'https://uat-api.myfreescorenow.com/api/auth/member/3B/status-check',
      'https://uat-api.myfreescorenow.com/api/auth/member/3B/refresh',
      'https://uat-api.myfreescorenow.com/api/auth/member/3B/check-history',
    ]);
    // these carry the client token in the JSON body per vendor schema
    const payload = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(payload.client_token).toBe('ctok');
  });

  it('3B print uses form-data encoding per vendor docs', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, message: 'ok', token: 'tok-9' }),
      )
      .mockImplementation(async () => jsonResponse({ success: true }));

    const provider = new MyFreeScoreNowProvider(
      makeConfig({ MFSN_CLIENT_TOKEN: 'ctok' }),
    );
    await provider.getMember3BPrint('m@example.com');

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(
      'https://uat-api.myfreescorenow.com/api/auth/3B/epicpro/print',
    );
    expect((init.headers as Record<string, string>)['Content-Type']).toBe(
      'application/x-www-form-urlencoded',
    );
  });
});

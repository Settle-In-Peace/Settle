import { LettersService } from './letters.service';
import { LETTER_TEXT_VERSION, RELIEF_PATHS } from './relief-paths.content';

describe('LettersService', () => {
  let svc: LettersService;
  const input = {
    senderName: 'Test User',
    senderAddress: '123 Main St',
    senderCityStateZip: 'San Diego, CA 92101',
    creditorName: 'Example Bank',
    collectorName: 'ABC Collections',
    accountRef: '8100',
  };
  beforeEach(() => {
    svc = new LettersService();
  });

  it('generates a validation letter citing FDCPA 1692g', () => {
    const l = svc.generate('debt-validation', input);
    expect(l.body).toContain('1692g');
    expect(l.body).toContain('ABC Collections');
    expect(l.body).toContain('ending in 8100');
    expect(l.body).toContain(input.senderName);
    expect(l.version).toBe(LETTER_TEXT_VERSION);
    expect(l.instructions.length).toBeGreaterThan(2);
    // The 30-day clock is the consumer's dispute window after the collector's
    // initial notice — not a response deadline imposed on the collector.
    expect(l.body).not.toContain('Within thirty (30) days of your receipt');
  });

  it('falls back to creditorName when no collector given', () => {
    const { collectorName, ...rest } = input;
    const l = svc.generate('debt-validation', rest);
    expect(l.body).toContain('Example Bank');
  });

  it('generates a cease-communication letter citing 1692c', () => {
    const l = svc.generate('cease-communication', input);
    expect(l.body).toContain('1692c');
    expect(l.body).toContain('Rosenthal');
    expect(l.body).not.toContain('refuse to pay');
    expect(l.instructions.join(' ')).toContain('lawsuit');
  });

  it('hardship letter asks for written terms', () => {
    const l = svc.generate('hardship-request', input);
    expect(l.body).toContain('Written confirmation of all program terms');
    expect(l.body).toContain('Example Bank');
  });

  it('never embeds a full account number — only the fragment given', () => {
    const l = svc.generate('debt-validation', { ...input, accountRef: '8100' });
    expect(l.body).not.toMatch(/\b\d{12,}\b/);
  });

  it('rejects missing sender identity', () => {
    expect(() => svc.generate('debt-validation', { ...input, senderName: '' })).toThrow();
  });

  it('rejects missing creditor', () => {
    expect(() => svc.generate('hardship-request', { ...input, creditorName: '' })).toThrow();
  });

  it('carries the not-legal-advice footer with version stamp', () => {
    const l = svc.generate('cease-communication', input);
    expect(l.body).toContain('not legal advice');
    expect(l.body).toContain(LETTER_TEXT_VERSION);
  });
});

describe('Relief paths catalog', () => {
  it('has the expected six tracks', () => {
    expect(RELIEF_PATHS.map((p) => p.key).sort()).toEqual(
      ['bankruptcy', 'cease-communication', 'creditor-hardship', 'debt-validation', 'diy-settlement', 'nonprofit-counseling-dmp'].sort(),
    );
  });

  it('makes no guarantee/verified claims anywhere', () => {
    const all = JSON.stringify(RELIEF_PATHS).toLowerCase();
    expect(all).not.toContain('guaranteed');
    expect(all).not.toContain('we verify');
    expect(all).not.toContain('guarantee');
    expect(all).not.toContain('each one can carry statutory damages');
  });

  it('bankruptcy path points at the attorney directory', () => {
    const bk = RELIEF_PATHS.find((p) => p.key === 'bankruptcy')!;
    expect(bk.actions.some((a) => a.ref === '/attorneys')).toBe(true);
  });

  it('diy-settlement warns about statute-of-limitations reset', () => {
    const diy = RELIEF_PATHS.find((p) => p.key === 'diy-settlement')!;
    expect(JSON.stringify(diy.cautions)).toContain('statute of limitations');
  });
});

describe('cfpb-complaint packets', () => {
  it('generates a wizard-mapped complaint packet, not a letter', () => {
    const svc = new (require('./letters.service').LettersService)();
    const out = svc.generate('cfpb-complaint', {
      senderName: 'Jane Doe',
      senderAddress: '1 Main St',
      senderCityStateZip: 'Springfield, IL 62701',
      creditorName: 'Midland Credit Management',
      accountRef: '8100',
      productCategory: 'debt collection',
      issueSummary: 'They keep calling about a debt I never owed and refused to validate after my letter.',
      desiredResolution: 'Stop collection and remove any credit reporting',
    });
    expect(out.type).toBe('cfpb-complaint');
    expect(out.body).toContain('consumerfinance.gov/complaint');
    expect(out.body).toContain('STEP 4 — WHAT HAPPENED');
    expect(out.body).toContain('never owed and refused to validate');
    expect(out.body).toContain('Midland Credit Management');
    expect(out.body).not.toContain('Sincerely');
    expect(out.instructions.join(' ')).toContain('File it yourself');
  });

  it('uses safe defaults when optional complaint fields are missing', () => {
    const svc = new (require('./letters.service').LettersService)();
    const out = svc.generate('cfpb-complaint', {
      senderName: 'Jane Doe',
      senderAddress: '1 Main St',
      senderCityStateZip: 'Springfield, IL 62701',
      creditorName: 'Portfolio Recovery',
    });
    expect(out.body).toContain('debt collection');
    expect(out.body).toContain('Validate or withdraw the claim');
  });
});

/**
 * Relief-paths catalog — the honest menu of debt-relief options.
 * COMPLIANCE: no guarantees, no savings promises, no "verified" claims.
 * Content is educational; AI/self-counsel output is never authoritative legal advice.
 * LETTER_TEXT_VERSION stamps enforce re-consent/audit per legal-advisory skill.
 */

export const LETTER_TEXT_VERSION = '2026-12';

export interface ReliefPath {
  key: string;
  name: string;
  summary: string;
  bestFor: string[];
  howItWorks: string[];
  pros: string[];
  cons: string[];
  typicalCost: string;
  creditImpact: string;
  timeFrame: string;
  cautions: string[];
  actions: { label: string; kind: 'letter' | 'external' | 'internal'; ref: string }[];
}

export const RELIEF_PATHS: ReliefPath[] = [
  {
    key: 'nonprofit-counseling-dmp',
    name: 'Nonprofit Credit Counseling / Debt Management Plan',
    summary:
      'A nonprofit counseling agency (NFCC-member, e.g. GreenPath, Money Management International) reviews your budget free of charge and can enroll you in a Debt Management Plan that typically reduces credit-card interest rates substantially — often to single digits — with one consolidated monthly payment over 3–5 years.',
    bestFor: [
      'High-interest credit card debt you genuinely cannot repay at current APRs',
      'Steady income that covers a consolidated payment',
      'Wanting to avoid bankruptcy and settlement damage',
    ],
    howItWorks: [
      'Free counseling session (phone or online) — no obligation',
      'Agency proposes a DMP to your creditors; most major issuers participate',
      'You make one monthly payment to the agency; they pay creditors',
      'Enrolled cards are usually closed to new charges',
      'Completion in 3–5 years with substantially lower interest',
    ],
    pros: [
      'Interest rates often cut to roughly 0–8% depending on the creditor',
      'One payment replaces many',
      'No new loan, no settlement charge-offs, far milder credit impact than settlement or bankruptcy',
      'Nonprofit — initial consultation is free',
    ],
    cons: [
      'Enrolled cards are typically closed — available credit drops',
      'Monthly fee is common (typically modest, varies by state/agency)',
      'Usually consumer debt only — business cards often excluded',
      'Missing payments can eject you from the plan',
    ],
    typicalCost: 'Free consultation; DMP monthly fee commonly ~$25–$75 depending on state and agency',
    creditImpact: 'Mild compared to settlement or bankruptcy; closed cards can reduce available credit, but consistent payment history is positive over time',
    timeFrame: '3–5 years to completion',
    cautions: [
      'Verify nonprofit status — use NFCC-member agencies (nfcc.org)',
      'For-profit "debt relief" companies are NOT the same thing as nonprofit counseling',
    ],
    actions: [
      { label: 'Find an NFCC-member agency', kind: 'external', ref: 'https://www.nfcc.org' },
      { label: 'Track this path in my plan', kind: 'internal', ref: '/dashboard/debts' },
    ],
  },
  {
    key: 'creditor-hardship',
    name: 'Creditor Hardship Programs',
    summary:
      'Most major card issuers run internal hardship programs: temporarily reduced APR, waived late fees, or fixed-payment arrangements. You ask directly — no middleman, no fee.',
    bestFor: [
      'Temporary hardship (income disruption) rather than permanent insolvency',
      'Accounts not yet charged off',
      'One or two creditors rather than many',
    ],
    howItWorks: [
      'Call the number on your card or statement and ask for "hardship assistance" or a "payment plan"',
      'Explain the hardship honestly; ask specifically for reduced APR and fee waivers',
      'Get every term in writing before paying',
      'Programs typically run 6–12 months',
    ],
    pros: [
      'Free — no third party takes a cut',
      'Fast: a single phone call',
      'Can stop late-fee spiral immediately',
    ],
    cons: [
      'Temporary — usually 6–12 months, then rates revert',
      'Not advertised; you must ask, and terms vary by issuer',
      'Card may be frozen during the program',
    ],
    typicalCost: 'Free',
    creditImpact: 'Minimal if payments are made as agreed; the account may be reported as in a payment arrangement',
    timeFrame: '6–12 months typical',
    cautions: ['Get the agreement in writing — verbal promises are not enforceable'],
    actions: [{ label: 'Generate a hardship request letter', kind: 'letter', ref: 'hardship-request' }],
  },
  {
    key: 'debt-validation',
    name: 'Debt Validation Demand (FDCPA §809)',
    summary:
      'Within 30 days of a collector\'s first written notice, you can demand they validate the debt in writing. Collection must pause until they do. Many buyers of old debt cannot produce adequate documentation.',
    bestFor: [
      'Third-party collectors (not original creditors)',
      'Old debts, debts you don\'t recognize, or amounts that look wrong',
      'Within 30 days of the first collection notice — though a later demand still helps',
    ],
    howItWorks: [
      'Send the validation letter by certified mail, return receipt',
      'Collector must pause collection until they mail verification',
      'If they cannot validate, they must stop collecting',
      'Check your credit report for the same account — dispute mismatches separately',
    ],
    pros: [
      'Free and legally powerful',
      'Shifts the burden of proof to the collector',
      'Often ends collection on poorly documented old debt',
    ],
    cons: [
      'Does not erase a legitimate debt — collection can resume once validated',
      'The 30-day window for full protection is strict',
    ],
    typicalCost: 'Cost of certified mail',
    creditImpact: 'Neutral — does not remove accurate reporting',
    timeFrame: 'Collector response typically within weeks',
    cautions: [
      'Never ignore a lawsuit while waiting — court deadlines override everything',
      'In California the Rosenthal Act extends these rules to original creditors too',
    ],
    actions: [{ label: 'Generate my validation letter', kind: 'letter', ref: 'debt-validation' }],
  },
  {
    key: 'cease-communication',
    name: 'Cease-Communication Letter (FDCPA §805(c))',
    summary:
      'You can legally order a debt collector to stop contacting you. They may only contact you once more — to confirm they will stop or to notify you of specific legal action. Harassment after that violates federal law; California\'s Rosenthal Act extends this to original creditors.',
    bestFor: [
      'Collection contact that has become harassment',
      'When you need space to organize your response',
      'Debts you have decided not to pay (understand the trade-off first)',
    ],
    howItWorks: [
      'Send the cease-communication letter by certified mail',
      'Collection contact must stop except the single permitted final notice',
      'Document every violation after that — each one can carry statutory damages up to $1,000 plus actual damages',
    ],
    pros: [
      'The harassment stops — enforceable in court',
      'Violations after the letter can entitle you to damages',
    ],
    cons: [
      'IMPORTANT TRADE-OFF: with contact cut off, the collector\'s remaining leverage is a lawsuit — this letter can push some collectors to sue sooner',
      'Does not erase the debt or stop credit reporting',
    ],
    typicalCost: 'Cost of certified mail',
    creditImpact: 'Neutral — does not change what is reported',
    timeFrame: 'Effective on receipt',
    cautions: [
      'Understand the lawsuit trade-off before sending — sometimes a written-only communication request is safer than full cease',
      'Keep proof of mailing forever',
    ],
    actions: [{ label: 'Generate my cease-communication letter', kind: 'letter', ref: 'cease-communication' }],
  },
  {
    key: 'diy-settlement',
    name: 'Do-It-Yourself Settlement',
    summary:
      'After an account charges off (typically ~180 days delinquent), creditors and collectors often accept a lump sum for less than the balance — historically often 40–60%, though every case differs and outcomes vary widely. You can negotiate this yourself and keep the 15–25% a settlement company would charge.',
    bestFor: [
      'Debts already charged off or close to it',
      'Access to a lump sum (even a partial one — payment plans exist)',
      'Credit score already damaged, prioritizing resolution over score',
    ],
    howItWorks: [
      'Stop paying settlement companies — negotiate directly',
      'Start low, negotiate in writing only, never give bank-account access',
      'Get the settlement agreement IN WRITING before paying anything',
      'Ensure the letter states the payment resolves the debt in full',
      'Save the letter and proof of payment permanently',
    ],
    pros: [
      'No 15–25% settlement-company fee',
      'Debts resolve completely once settled',
      'Collection contact ends per-account as each settles',
    ],
    cons: [
      'Credit impact is real and already partly baked in by the delinquency',
      'Forgiven debt over $600 is generally taxable income (1099-C) — insolvency exception may apply; consult a tax professional',
      'Lawsuit risk exists while accounts are delinquent',
      'Results vary widely by creditor, account age, and circumstances',
    ],
    typicalCost: 'Whatever you negotiate — the settlement itself',
    creditImpact: 'Negative but time-limited; scoring impact fades as the settlement ages',
    timeFrame: 'Per-account negotiations take days to months',
    cautions: [
      'A small payment on old debt can reset the statute of limitations (4 years in California for written contracts) — know the age of every debt first',
      'Never pay before the written agreement is in hand',
    ],
    actions: [{ label: 'Track settlement progress', kind: 'internal', ref: '/dashboard/debts' }],
  },
  {
    key: 'bankruptcy',
    name: 'Bankruptcy (Chapter 7 / Chapter 13)',
    summary:
      'A legal discharge or reorganization of debt through federal court. For debt that is truly unpayable, bankruptcy often provides a faster and cheaper fresh start than years of delinquency. Chapter 7 discharges most unsecured debt in months; Chapter 13 is a 3–5 year court-supervised repayment plan.',
    bestFor: [
      'Debt genuinely unpayable within any realistic budget',
      'Active lawsuits, judgments, or garnishments',
      'When the math of every other option does not work',
    ],
    howItWorks: [
      'Consultations with bankruptcy attorneys are almost always free',
      'Chapter 7: means-test qualification, most unsecured debt discharged in roughly 3–6 months',
      'Chapter 13: court-approved repayment plan based on disposable income',
      'The automatic stay stops collection, lawsuits, and garnishments immediately upon filing',
    ],
    pros: [
      'The only option that is legally binding on ALL creditors at once',
      'Automatic stay stops everything on filing day',
      'Credit recovery often begins immediately after discharge — many filers rebuild faster than people in multi-year delinquency',
    ],
    cons: [
      'Public record; remains on credit reports up to 10 years (Chapter 7)',
      'Some debts survive: most taxes, student loans, child support',
      'Chapter 7 can cost some non-exempt assets; attorney/court fees apply',
    ],
    typicalCost: 'Chapter 7 attorney fees commonly ~$1,000–$2,500 plus filing fees; many attorneys offer payment plans',
    creditImpact: 'Severe but finite — recovery typically begins at discharge rather than years later',
    timeFrame: 'Chapter 7: roughly 3–6 months; Chapter 13: 3–5 years',
    cautions: [
      'This page is education, not legal advice — a licensed attorney must evaluate your specific case',
      'Never transfer assets or pay preferred creditors before filing without attorney guidance',
    ],
    actions: [
      { label: 'Browse bankruptcy attorneys', kind: 'internal', ref: '/attorneys' },
      { label: 'Compare all my options', kind: 'internal', ref: '/relief-options' },
    ],
  },
];

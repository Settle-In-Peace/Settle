import { Injectable, BadRequestException } from '@nestjs/common';
import { LETTER_TEXT_VERSION } from './relief-paths.content';

export type LetterType =
  | 'debt-validation'
  | 'cease-communication'
  | 'hardship-request'
  | 'cfpb-complaint';

export interface LetterInput {
  senderName: string;
  senderAddress: string;
  senderCityStateZip: string;
  creditorName: string;
  collectorName?: string; // for validation/cease letters — the party contacting the user
  accountRef?: string; // last-4 or reference fragment, never a full account number
  amountReferenced?: string; // optional free-text amount as stated by collector
  date?: string; // ISO date string; defaults to today
  // CFPB complaint wizard fields (cfpb-complaint type only)
  productCategory?: string; // e.g. "credit card", "debt collection", "credit reporting"
  issueSummary?: string; // what happened, user's own words — woven into the narrative
  desiredResolution?: string; // e.g. "correct the report", "stop the calls", "refund"
  companyContactDate?: string; // when the user first raised it with the company
}

export interface GeneratedLetter {
  type: LetterType;
  version: string;
  subject: string;
  body: string;
  instructions: string[];
}

/**
 * Letter generator — FDCPA §809 validation, FDCPA §805(c) cease-communication,
 * and creditor hardship requests. Text is versioned (LETTER_TEXT_VERSION) so
 * generated artifacts can be audited against the copy the user saw.
 *
 * These are template documents, not legal advice; the footer says so.
 */
@Injectable()
export class LettersService {
  generate(type: LetterType, input: LetterInput): GeneratedLetter {
    if (!input.senderName?.trim()) throw new BadRequestException('senderName is required');
    if (!input.creditorName?.trim()) throw new BadRequestException('creditorName is required');
    if (!input.senderAddress?.trim() || !input.senderCityStateZip?.trim()) {
      throw new BadRequestException('return address is required');
    }
    const date = input.date ?? new Date().toISOString().slice(0, 10);
    switch (type) {
      case 'debt-validation':
        return this.debtValidation(input, date);
      case 'cease-communication':
        return this.ceaseCommunication(input, date);
      case 'hardship-request':
        return this.hardshipRequest(input, date);
      case 'cfpb-complaint':
        return this.cfpbComplaint(input, date);
      default:
        throw new BadRequestException(`unknown letter type: ${type}`);
    }
  }

  private header(input: LetterInput, date: string): string {
    return [
      input.senderName,
      input.senderAddress,
      input.senderCityStateZip,
      '',
      date,
      '',
      'VIA CERTIFIED MAIL — RETURN RECEIPT REQUESTED',
      '',
    ].join('\n');
  }

  private footer(): string {
    return [
      '',
      '—',
      `Template version ${LETTER_TEXT_VERSION}. This document is a template generated for convenience`,
      'and is not legal advice. Consult a licensed attorney for advice about your situation.',
    ].join('\n');
  }

  private debtValidation(input: LetterInput, date: string): GeneratedLetter {
    const collector = input.collectorName?.trim() || input.creditorName;
    const acct = input.accountRef ? `account/reference ending in ${input.accountRef}` : 'the account referenced in your correspondence';
    const amt = input.amountReferenced ? ` in the amount of ${input.amountReferenced}` : '';
    const body = `${this.header(input, date)}${collector}
Re: Demand for validation of alleged debt — ${acct}

To whom it may concern:

I am writing in response to your communication claiming that I owe a debt${amt} on the above-referenced account.

Under the Fair Debt Collection Practices Act, 15 U.S.C. § 1692g(b), I hereby dispute this debt and demand validation. Within thirty (30) days of your receipt of this letter, please provide:

1. Verification of the debt, including the amount owed and how it was calculated;
2. The name and address of the original creditor;
3. A copy of any judgment, if applicable;
4. Documentation establishing that you are licensed or otherwise authorized to collect this debt in my state; and
5. The chain of assignment showing your authority to collect this specific account.

Until you provide this validation, you must cease all collection activity as required by 15 U.S.C. § 1692g(b). If you report this debt to any consumer reporting agency, you must report it as disputed.

This letter is not a refusal to pay. It is a demand that you prove the debt is valid, that the amount is correct, and that you have the legal right to collect it — as federal law entitles me to require.

All future communication must be in writing to the address above. Do not contact me by telephone.

Sincerely,

${input.senderName}
${this.footer()}`;
    return {
      type: 'debt-validation',
      version: LETTER_TEXT_VERSION,
      subject: `Debt validation demand — ${collector}`,
      body,
      instructions: [
        'Send by USPS Certified Mail with Return Receipt — keep the receipt permanently',
        'Send within 30 days of the collector\'s first written notice for full FDCPA protection',
        'Keep a copy of the signed letter',
        'If they continue collecting without validating, document every contact — it may be a violation',
      ],
    };
  }

  private ceaseCommunication(input: LetterInput, date: string): GeneratedLetter {
    const collector = input.collectorName?.trim() || input.creditorName;
    const acct = input.accountRef ? `account/reference ending in ${input.accountRef}` : 'the account referenced in your correspondence';
    const body = `${this.header(input, date)}${collector}
Re: Cease communication demand — ${acct}

To whom it may concern:

Under the Fair Debt Collection Practices Act, 15 U.S.C. § 1692c(c), I hereby notify you in writing that I refuse to pay the alleged debt referenced above and/or that I wish you to cease further communication with me regarding it.

You may contact me one further time only, and only to advise me that:
1. Your collection efforts are being terminated; or
2. You or the creditor intend to invoke a specific remedy authorized by law.

Any other contact — by phone, text message, or in writing — after your receipt of this letter violates federal law. California residents: the Rosenthal Fair Debt Collection Practices Act (Civil Code § 1788 et seq.) applies these same standards to original creditors, and violations may give rise to statutory damages, actual damages, and attorney's fees.

I am documenting all contact attempts. This letter does not waive any rights or defenses, including the statute of limitations.

Sincerely,

${input.senderName}
${this.footer()}`;
    return {
      type: 'cease-communication',
      version: LETTER_TEXT_VERSION,
      subject: `Cease communication — ${collector}`,
      body,
      instructions: [
        'Send by USPS Certified Mail with Return Receipt',
        'IMPORTANT: cutting off contact leaves a lawsuit as the collector\'s main remaining remedy — understand this trade-off before sending',
        'Log every contact after they receive it — violations can carry statutory damages',
      ],
    };
  }

  /**
   * CFPB complaint packet — NOT a letter. Structured content mapped to the
   * consumerfinance.gov complaint wizard fields, which the user pastes in
   * themselves. There is no complaint-submission API (the public CFPB API is
   * read-only); self-service means the consumer files their own complaint.
   */
  private cfpbComplaint(input: LetterInput, date: string): GeneratedLetter {
    const company = (input.collectorName?.trim() || input.creditorName).trim();
    const product = input.productCategory?.trim() || 'debt collection';
    const summary = input.issueSummary?.trim()
      || 'The company is attempting to collect a debt I have disputed, and has not substantiated it despite my written request.';
    const resolution = input.desiredResolution?.trim()
      || 'Validate or withdraw the claim, correct any inaccurate credit reporting, and stop collection contact until resolved';
    const acct = input.accountRef ? ` ending in ${input.accountRef}` : '';
    const timeline = input.companyContactDate
      ? `On or about ${input.companyContactDate}, I contacted the company about this matter.`
      : 'I have raised this matter with the company directly.';
    const body = `CFPB COMPLAINT PACKET — prepared ${date}
File YOURSELF at https://www.consumerfinance.gov/complaint/ — each block below maps to a step in their wizard.

────────────────────────────────────────
STEP 1 — COMPANY
Company name: ${company}
(Use the company search in the wizard — pick the exact legal entity that appears on your letter or credit report.)

STEP 2 — PRODUCT
Product category: ${product}
${product.toLowerCase().includes('collection') ? 'Sub-product: "I do not owe this debt" or "debt is not mine" — choose whichever matches your situation' : 'Choose the closest matching sub-product in the wizard'}

STEP 3 — ISSUE
${product.toLowerCase().includes('collection') ? 'Issue: "Attempts to collect debt not owed" or "Written notification about debt — didn\'t receive enough information to verify debt"' : 'Choose the closest matching issue — read the wizard options carefully'}

STEP 4 — WHAT HAPPENED (paste this narrative — edit anything inaccurate):
────────────────────────────────────────
${summary}

${timeline} This concerns the account${acct} referenced in their communications.

The company\'s conduct has caused me concrete harm: repeated collection pressure on a debt whose validity and amount remain unproven, time spent responding and documenting, and ongoing concern about inaccurate credit reporting affecting my ability to obtain housing, credit, and utilities.

I have kept copies of all correspondence and notes of every contact, and can provide them on request.
────────────────────────────────────────
(If the wizard limits length, keep the first and last paragraphs and trim the middle — never remove your documented facts.)

STEP 5 — RESOLUTION REQUESTED
${resolution}

STEP 6 — YOUR INFORMATION
Use your real name, current mailing address, and an email you actually read — the company\'s response and the CFPB\'s updates arrive there.
Do NOT include your full account number, SSN, or birthdate anywhere in the narrative — the complaint becomes part of a public process.
────────────────────────────────────────`;
    return {
      type: 'cfpb-complaint',
      version: LETTER_TEXT_VERSION,
      subject: `CFPB complaint packet — ${company}`,
      body,
      instructions: [
        'File it yourself at consumerfinance.gov/complaint — there is no submission API; anyone claiming to file for you cannot do it legitimately',
        'Attach your evidence in the wizard: the validation letter you sent, their responses (or lack of them), credit-report screenshots',
        'The CFPB forwards the complaint to the company — most companies respond within 15 days, often with real action because the regulator is watching',
        'Keep the complaint reference number — if the company does not respond or the response is inadequate, that reference is the escalation record',
        'Filing a complaint is free and your legal right — it cannot hurt your credit, and retaliation for it is itself a violation',
      ],
    };
  }

  private hardshipRequest(input: LetterInput, date: string): GeneratedLetter {
    const acct = input.accountRef ? `ending in ${input.accountRef}` : 'referenced in the enclosed statement';
    const body = `${this.header(input, date)}${input.creditorName}
Re: Hardship assistance request — account ${acct}

To whom it may concern:

I am writing to request enrollment in your hardship assistance program for the above-referenced account.

Due to a documented reduction in income / financial hardship, I am currently unable to sustain the contractual minimum payments at the current interest rate. I intend to honor this debt and am requesting your help in making repayment feasible. Specifically, I request:

1. A reduced interest rate for a defined hardship period;
2. Waiver of late fees and penalty pricing during that period;
3. A fixed, affordable monthly payment arrangement; and
4. Written confirmation of all program terms before the first payment.

Please respond in writing with the hardship options available for this account. I am prepared to begin the agreed arrangement immediately upon receiving written terms.

Thank you for your prompt attention.

Sincerely,

${input.senderName}
${this.footer()}`;
    return {
      type: 'hardship-request',
      version: LETTER_TEXT_VERSION,
      subject: `Hardship request — ${input.creditorName}`,
      body,
      instructions: [
        'Calling the issuer\'s hardship line is usually faster than mailing — use this letter as your script and paper trail',
        'Get every promised term in writing before paying',
        'Programs typically run 6–12 months — ask what happens at the end',
      ],
    };
  }
}

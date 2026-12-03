import { Injectable, BadRequestException } from '@nestjs/common';
import { LETTER_TEXT_VERSION } from './relief-paths.content';

export type LetterType = 'debt-validation' | 'cease-communication' | 'hardship-request';

export interface LetterInput {
  senderName: string;
  senderAddress: string;
  senderCityStateZip: string;
  creditorName: string;
  collectorName?: string; // for validation/cease letters — the party contacting the user
  accountRef?: string; // last-4 or reference fragment, never a full account number
  amountReferenced?: string; // optional free-text amount as stated by collector
  date?: string; // ISO date string; defaults to today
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

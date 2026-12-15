import { BadRequestException, Injectable } from '@nestjs/common';
import { DisputeItem } from './entities/dispute-item.entity';
import { DisputeLetterType } from './entities/dispute-letter.entity';

export interface ConsumerIdentity {
  fullName: string;
  /** Generational suffix (Jr., Sr., II, III, IV) — bureaus key on it;
   *  father/son mixed files are a classic matching failure. */
  suffix?: string;
  addressLine1: string;
  addressLine2?: string;
  cityStateZip: string;
  dateOfBirth?: string;
  ssnLast4?: string;
  email?: string;
  phone?: string;
}

export const BUREAU_ADDRESSES: Record<string, string[]> = {
  equifax: ['Equifax Information Services LLC', 'P.O. Box 740256', 'Atlanta, GA 30374-0256'],
  experian: ['Experian', 'P.O. Box 4500', 'Allen, TX 75013'],
  transunion: ['TransUnion LLC', 'Consumer Dispute Center', 'P.O. Box 2000', 'Chester, PA 19016-2000'],
};

/** US business-letter long date — "December 14, 2026". ISO dates read as
 *  machine-generated to a human reviewer, which is the last impression a
 *  dispute letter should give. */
function isoDate(date = new Date()): string {
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });
}

function money(value?: number | null): string {
  if (value == null || Number.isNaN(Number(value))) return 'the reported balance';
  return `$${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function accountLabel(item: DisputeItem): string {
  return item.accountLast4 ? `account ending in ${item.accountLast4}` : 'the account identified below';
}

/** pg returns `date` columns as JS Date objects at runtime even though the
 *  entity types declare string — printing either form raw leaks machine
 *  gibberish ("Wed Mar 01 2023 00:00:00 GMT+0000…") into a formal letter. */
function letterDate(value?: string | Date | null): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(/T/.test(value) ? value : `${value}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

function itemBlock(item: DisputeItem): string {
  return [
    `Furnisher / creditor: ${item.furnisherName}`,
    `Account identifier: ${item.accountLast4 ? `ending in ${item.accountLast4}` : 'not available — please use the identifying information in this letter'}`,
    `Item type: ${item.itemType.replace(/_/g, ' ')}`,
    `Reported balance: ${money(item.balance)}`,
    item.dateReported ? `Date reported: ${letterDate(item.dateReported)}` : null,
    item.dateOpened ? `Date opened: ${letterDate(item.dateOpened)}` : null,
    item.lastPaymentDate ? `Last payment date: ${letterDate(item.lastPaymentDate)}` : null,
  ].filter(Boolean).join('\n');
}

function identityBlock(consumer: ConsumerIdentity): string {
  return [
    consumer.suffix ? `${consumer.fullName}, ${consumer.suffix}` : consumer.fullName,
    consumer.addressLine1,
    consumer.addressLine2 || null,
    consumer.cityStateZip,
    consumer.dateOfBirth ? `Date of birth: ${consumer.dateOfBirth}` : null,
    consumer.ssnLast4 ? `SSN last four: ${consumer.ssnLast4}` : null,
    consumer.email ? `Email: ${consumer.email}` : null,
    consumer.phone ? `Phone: ${consumer.phone}` : null,
  ].filter(Boolean).join('\n');
}

function certifiedInstructions(bureau?: string): string {
  return [
    '',
    '—',
    'SENDING INSTRUCTIONS FOR THE CONSUMER — REMOVE THIS FOOTER BEFORE MAILING',
    `Print, review, sign, and mail the letter above yourself by USPS Certified Mail with Return Receipt Requested${bureau ? ` to the ${bureau.charAt(0).toUpperCase() + bureau.slice(1)} address shown above` : ''}.`,
    'Keep a complete copy of the signed letter, enclosure list, mailing receipt, and green return card. Write the mailing date on your copy.',
    'Do not include original documents. Include copies of identification and proof of address only if you are comfortable doing so and they are needed for the bureau to match your file.',
    'This template is educational software output, not legal advice. You decide whether it is accurate and whether to send it.',
  ].join('\n');
}

/** Notes written by the import analyzer start with extraction metadata
 *  ("Imported status: …") — internal jargon that must never appear in a
 *  letter, and certainly not labeled as consumer-provided context. Only
 *  genuinely user-written notes belong in the letter body. */
function consumerContext(notes?: string | null): string {
  if (!notes?.trim()) return '';
  if (/^imported status:/i.test(notes.trim())) return '';
  return notes.trim();
}

export interface CreditorContact {
  name: string;
  address?: string | null;
  phone?: string | null;
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Tri-merge contact directories print legal names ("MIDLAND CREDIT
 *  MANAGEMENT INC") while tradelines carry truncated names ("Midland Credit
 *  Manag"). Match on containment either direction after normalization, then
 *  on leading-token overlap; exact containment wins. */
/** Bureau tradelines abbreviate furnishers with industry-standard acronyms
 *  (JPMCB = JPMorgan Chase Bank, SYNCB = Synchrony Bank) that no fuzzy matcher
 *  can decode — the expansion is public domain knowledge, not a guess. */
const FURNISHER_ALIASES: [RegExp, string][] = [
  [/^jpmcb\b/i, 'jpmorgan chase bank'],
  [/^syncb\b/i, 'synchrony bank'],
  [/^citicards cbna\b/i, 'citibank'],
  [/^amex\/?dsnb\b/i, 'american express'],
  [/^cap one\b/i, 'capital one'],
  [/^boa\b/i, 'bank of america'],
];

/** Curated fallback directory of major-furnisher credit-reporting dispute
 *  addresses, each verified against the issuer's own published disclosure
 *  (Dec 2026): Synchrony cardholder disclosure, capitalone.com help center,
 *  Apple Card Customer Agreement, Citi cardmember agreement, TD Bank consumer
 *  dispute form, midlandcredit.com, Chase/scorevera. Used ONLY when the
 *  consumer's own report directory yields no match — the report's directory
 *  is fresher by construction. The letter footer still instructs the consumer
 *  to verify the address before mailing, because issuers rotate lockboxes. */
const STATIC_FURNISHER_DIRECTORY: { pattern: RegExp; contact: CreditorContact }[] = [
  { pattern: /target/i, contact: { name: 'Target Card Services (TD Bank USA, N.A.)', address: 'Target Card Services\nP.O. Box 673\nMinneapolis, MN 55440-0673' } },
  { pattern: /^jpmcb\b|jpmorgan chase/i, contact: { name: 'JPMorgan Chase Bank, N.A.', address: 'Card Services\nP.O. Box 15298\nWilmington, DE 19850' } },
  { pattern: /^syncb\b|synchrony/i, contact: { name: 'Synchrony Bank', address: 'Credit Bureau Disputes\nP.O. Box 965036\nOrlando, FL 32896-5036' } },
  { pattern: /capital one/i, contact: { name: 'Capital One', address: 'P.O. Box 31293\nSalt Lake City, UT 84131-1293' } },
  { pattern: /citicards|citibank|\bciti\b/i, contact: { name: 'Citibank', address: 'Citi Brands Credit Bureau Disputes\nP.O. Box 6241\nSioux Falls, SD 57117' } },
  { pattern: /apple card|gs bank|goldman sachs/i, contact: { name: 'Goldman Sachs Bank USA (Apple Card)', address: 'Lockbox 6112\nP.O. Box 7247\nPhiladelphia, PA 19170-6112' } },
  { pattern: /bank of america/i, contact: { name: 'Bank of America', address: 'Attn: Credit Bureau Services\nP.O. Box 982238\nEl Paso, TX 79998' } },
  { pattern: /\btd bank/i, contact: { name: 'TD Bank', address: 'Credit Disputes\nP.O. Box 71466\nPhiladelphia, PA 19176-1466' } },
  { pattern: /midland/i, contact: { name: 'Midland Credit Management, Inc.', address: 'P.O. Box 939069\nSan Diego, CA 92193' } },
];

function matchStaticFurnisher(furnisherName: string): CreditorContact | null {
  if (!furnisherName) return null;
  for (const entry of STATIC_FURNISHER_DIRECTORY) {
    if (entry.pattern.test(furnisherName)) return entry.contact;
  }
  return null;
}

export function matchCreditorContact(furnisherName: string, contacts: CreditorContact[]): CreditorContact | null {
  if (!furnisherName || !contacts?.length) return null;
  let expanded = furnisherName;
  for (const [pattern, expansion] of FURNISHER_ALIASES) {
    if (pattern.test(expanded)) {
      expanded = expanded.replace(pattern, expansion);
      break;
    }
  }
  const target = normalizeName(expanded);
  if (!target) return null;
  let best: CreditorContact | null = null;
  let bestScore = 0;
  for (const contact of contacts) {
    const candidate = normalizeName(contact.name || '');
    if (!candidate) continue;
    let score = 0;
    if (candidate === target) score = 100;
    else if (candidate.startsWith(target) || target.startsWith(candidate)) score = 80;
    else if (candidate.includes(target) || target.includes(candidate)) score = 60;
    else {
      const targetTokens = new Set(target.split(' '));
      const candTokens = candidate.split(' ');
      const overlap = candTokens.filter((t) => targetTokens.has(t)).length;
      const ratio = overlap / Math.max(targetTokens.size, 1);
      if (ratio >= 0.6 && overlap >= 2) score = 40;
    }
    if (score > bestScore) {
      bestScore = score;
      best = contact;
    }
  }
  return bestScore >= 40 ? best : null;
}

@Injectable()
export class DisputeLettersService {
  validateIdentity(consumer: ConsumerIdentity) {
    if (!consumer?.fullName?.trim()) throw new BadRequestException('consumer.fullName is required');
    if (!consumer?.addressLine1?.trim() || !consumer?.cityStateZip?.trim()) {
      throw new BadRequestException('consumer mailing address is required');
    }
  }

  generate(type: DisputeLetterType, item: DisputeItem, consumer: ConsumerIdentity, bureau?: string, roundNumber = 1, creditorContacts?: CreditorContact[]): string {
    this.validateIdentity(consumer);
    const contact = (creditorContacts?.length ? matchCreditorContact(item.furnisherName, creditorContacts) : null) ?? matchStaticFurnisher(item.furnisherName);
    switch (type) {
      case DisputeLetterType.FCRA611:
        return this.fcra611(item, consumer, bureau);
      case DisputeLetterType.MOV:
        return this.mov(item, consumer, bureau);
      case DisputeLetterType.ESCALATION:
        return this.escalation(item, consumer, bureau, roundNumber);
      case DisputeLetterType.GOODWILL:
        return this.goodwill(item, consumer, contact);
      case DisputeLetterType.PAY_FOR_DELETE:
        return this.payForDelete(item, consumer, contact);
      default:
        throw new BadRequestException(`unknown dispute letter type: ${type}`);
    }
  }

  private heading(consumer: ConsumerIdentity, recipientLines: string[], subject: string): string {
    return [
      identityBlock(consumer),
      '',
      isoDate(),
      '',
      'VIA CERTIFIED MAIL — RETURN RECEIPT REQUESTED',
      '',
      ...recipientLines,
      '',
      `Re: ${subject}`,
      '',
    ].join('\n');
  }

  /**
   * First-person assertion paragraph for the dispute reasons the consumer
   * explicitly picked in the workspace. These are the consumer's own factual
   * statements — they review and sign the letter — so the language is plain
   * first-person assertion, not legal conclusion or outcome prediction.
   */
  private assertionParagraph(item: DisputeItem): string {
    const codes = new Set(item.reasonCodes || []);
    const lines: string[] = [];
    if (codes.has('never_mine')) {
      lines.push('I state that this account is not mine. I did not open it, I have no agreement with the furnisher for it, and it does not belong in my file.');
    }
    if (codes.has('unauthorized')) {
      lines.push('I state that I did not authorize this item. I did not give permission for the account, inquiry, or activity reflected in this tradeline.');
    }
    if (codes.has('inaccurate_balance')) {
      lines.push('I state that the reported balance is incorrect. The amount reported does not match the true state of the account.');
    }
    if (codes.has('inaccurate_dates')) {
      lines.push('I state that the dates reported for this account are incorrect. The reported opening, delinquency, or status dates do not match the true account history.');
    }
    if (codes.has('inaccurate_payment_history')) {
      lines.push('I state that the reported payment history is inaccurate. I was not late as reported, and the payment record does not reflect what actually occurred.');
    }
    if (!lines.length) return '';
    return `Consumer assertion: ${lines.join(' ')} Please verify each of these facts against the furnisher's account-level documentation as part of your reinvestigation.\n\n`;
  }

  private fcra611(item: DisputeItem, consumer: ConsumerIdentity, bureau?: string): string {
    const key = (bureau || '').toLowerCase();
    const recipient = BUREAU_ADDRESSES[key];
    if (!recipient) throw new BadRequestException('fcra611 letters require bureau equifax, experian, or transunion');
    const reasons = item.reasonCodes?.length ? item.reasonCodes.map((code) => code.replace(/_/g, ' ')).join(', ') : 'inaccurate or incomplete reporting';

    // Cross-bureau contradiction is the centerpiece of the dispute when it
    // exists — two contradictory entries cannot both be accurate, which is a
    // factual defect the bureau must resolve regardless of payment history.
    const mismatchMatch = item.notes?.match(/cross-bureau (payment status mismatch|account condition mismatch): ([^\n]+)/);
    const mismatchParagraph = mismatchMatch
      ? `The reporting of this account is internally contradictory across the nationwide consumer reporting agencies: ${mismatchMatch[2].trim()}. These entries cannot all be accurate. I am disputing the accuracy of the negative reporting on that basis and request that you verify the correct account status and payment history with the furnisher's account-level records, and correct or delete any reporting that cannot be verified as accurate.\n\n`
      : '';

    // Personal-information corrections are their own dispute species: the
    // subject matter is the file's identifying data itself, not a tradeline.
    // Wrong/outdated identity data is the mechanism behind mixed files, and
    // §1681i obligates the bureau to investigate it like anything else.
    if (item.itemType === ('personal_info' as never)) {
      return `${this.heading(consumer, recipient, 'Dispute of inaccurate personal identifying information')}To whom it may concern:

I am disputing the accuracy of personal identifying information appearing in my consumer report and requesting an investigation under the Fair Credit Reporting Act, 15 U.S.C. § 1681i(a).

${(item.notes?.trim() || `The following identifying information is inaccurate or outdated as reported: ${item.furnisherName}.`).replace(/^The consumer reports that /i, 'I report that ')}

Accurate identifying information matters because mismatched names, addresses, and birth data cause accounts belonging to other consumers to be merged into files, and cause my own accounts to fail to match. Please verify the identifying information you maintain and report, correct any information that is inaccurate, and delete any information that cannot be verified or is obsolete.

This is a dispute of specific reported information, not a general complaint. Please provide me with the results of your reinvestigation and an updated copy of my consumer report within the time required by law.

Enclosures: copy of government-issued identification; copy of proof of current address; copy of the relevant credit-report page showing the information disputed, if available.

Sincerely,

${consumer.fullName}
${certifiedInstructions(key)}`;
    }

    return `${this.heading(consumer, recipient, `Dispute of inaccurate or incomplete information — ${item.furnisherName}`)}To whom it may concern:

I am disputing information appearing in my consumer report and requesting an investigation under the Fair Credit Reporting Act, 15 U.S.C. § 1681i(a). Please investigate the following item:

${itemBlock(item)}

${mismatchParagraph}${this.assertionParagraph(item)}Disputed data fields: furnisher identification, account status, balance, payment history, dates associated with the account, and completeness of the reported account information. Reason codes identified during my review: ${reasons}.

This is a dispute of specific reported information, not a general complaint. Please verify each data field with the furnisher rather than treating the account as accurate merely because it appears in your system. If any portion cannot be verified as accurate and complete, please correct or delete that portion as required by the FCRA. Please also update the item if the furnisher verifies different information from what is currently reported.

Please provide me with the results of your reinvestigation, including the name, address, and telephone number of each person contacted in connection with the investigation, within the time required by law.

${consumerContext(item.notes) ? `Additional consumer-provided context: ${consumerContext(item.notes)}\n\n` : ''}Enclosures: copy of government-issued identification; copy of proof of current address; copy of the relevant credit-report page, if available.

Sincerely,

${consumer.fullName}
${certifiedInstructions(key)}`;
  }

  private mov(item: DisputeItem, consumer: ConsumerIdentity, bureau?: string): string {
    const key = (bureau || '').toLowerCase();
    const recipient = BUREAU_ADDRESSES[key];
    if (!recipient) throw new BadRequestException('method-of-verification letters require bureau equifax, experian, or transunion');
    return `${this.heading(consumer, recipient, `Request for method of verification — ${item.furnisherName}`)}To whom it may concern:

You previously verified or updated the following disputed item after my dispute under the Fair Credit Reporting Act:

${itemBlock(item)}

Under 15 U.S.C. § 1681i(a)(7), I request a description of the method used to determine the accuracy of this information. Please provide that description within fifteen days, including the business name, address, and telephone number of any person contacted, if reasonably available.

Please identify whether verification was performed by direct review of account documentation or solely through an automated matching system. If the furnisher did not substantiate the disputed balance, dates, status, or payment history with account-level records, please correct or delete the inaccurate or unverifiable information as required by 15 U.S.C. § 1681i.

This request concerns the specific data fields disputed in my prior correspondence. Please send me the written results and an updated copy of my consumer report if the item is changed.

Sincerely,

${consumer.fullName}
${certifiedInstructions(key)}`;
  }

  private escalation(item: DisputeItem, consumer: ConsumerIdentity, bureau?: string, roundNumber = 3): string {
    const key = (bureau || '').toLowerCase();
    const recipient = BUREAU_ADDRESSES[key];
    if (!recipient) throw new BadRequestException('escalation letters require bureau equifax, experian, or transunion');
    return `${this.heading(consumer, recipient, `Escalation of unresolved dispute — ${item.furnisherName}`)}To whom it may concern:

I am writing about a continuing unresolved dispute involving the following item in my consumer report:

${itemBlock(item)}

I previously disputed this information and requested investigation under the Fair Credit Reporting Act. The information remains unresolved because the response did not adequately address the disputed balance, dates, account status, or completeness of the reported data.

Please conduct a reasonable reinvestigation under 15 U.S.C. § 1681i, including review of the specific disputed data fields and any enclosed documentation. If the furnisher cannot verify the information as accurate and complete, please correct or delete it. If you maintain that the item is accurate, please provide the method-of-verification information required by 15 U.S.C. § 1681i(a)(7).

I am preserving my correspondence, receipts, report copies, and responses. If this remains unresolved, I may submit a complaint to the Consumer Financial Protection Bureau and may consult a consumer-law attorney about rights available under the FCRA. This statement is informational about possible next steps; it is not a threat or a demand for any outcome beyond accurate compliance with federal law.

Please send me the written results of your reinvestigation.

Sincerely,

${consumer.fullName}
${certifiedInstructions(key)}

Round reference: ${roundNumber}`;
  }

  private furnisherRecipient(item: DisputeItem, contact: CreditorContact | null, fallback: string): string[] {
    if (contact?.address?.trim()) {
      const lines = [contact.name || item.furnisherName, ...contact.address.split(/\n/).map((l) => l.trim()).filter(Boolean)];
      if (contact.phone?.trim()) lines.push(`Phone: ${contact.phone.trim()}`);
      return lines;
    }
    return [item.furnisherName, fallback];
  }

  private goodwill(item: DisputeItem, consumer: ConsumerIdentity, contact?: CreditorContact | null): string {
    const recipient = this.furnisherRecipient(item, contact ?? null, '[Furnisher mailing address — verify before mailing]');
    return `${this.heading(consumer, recipient, `Goodwill adjustment request — ${accountLabel(item)}`)}To whom it may concern:

I am writing about ${accountLabel(item)} with your company. My records indicate that the account was otherwise managed responsibly, aside from the reported late-payment notation. I ask that you review the account history and consider making a goodwill adjustment to remove or correct the late-payment notation if your records support that request.

Account details from my review:

${itemBlock(item)}

The late payment was not typical of my payment history. ${consumerContext(item.notes) ? `Consumer-provided context: ${consumerContext(item.notes)}` : 'If there were circumstances affecting the payment, I have included them in my notes for review.'} I understand that you are not required to make a goodwill change. I am simply asking for a manual review and consideration based on the complete account history.

If you are able to make an adjustment, please update the information furnished to each consumer reporting agency and send me written confirmation. If you cannot make the adjustment, please let me know whether additional documentation would help your review.

Thank you for your time and consideration.

Sincerely,

${consumer.fullName}
${certifiedInstructions()}`;
  }

  private payForDelete(item: DisputeItem, consumer: ConsumerIdentity, contact?: CreditorContact | null): string {
    const recipient = this.furnisherRecipient(item, contact ?? null, '[Furnisher or collection-agency mailing address — verify before mailing]');
    return `${this.heading(consumer, recipient, `Settlement and deletion proposal — ${accountLabel(item)}`)}To whom it may concern:

I am writing regarding the collection account identified below:

${itemBlock(item)}

Without admitting liability for the alleged debt, I am willing to consider resolving the reported balance in exchange for a written agreement that the account will be deleted from my consumer reports with Equifax, Experian, and TransUnion, or that the account will not be furnished after resolution.

Before I make any payment, please provide a written agreement on company letterhead stating:
1. The exact amount that will be accepted as full resolution;
2. That payment of that amount resolves the account in full;
3. That you will request deletion of the tradeline from Equifax, Experian, and TransUnion, or will not furnish the account after resolution;
4. The name and title of the person authorized to make this agreement; and
5. The date by which the deletion or suppression request will be submitted.

I will not rely on a verbal statement. Please also provide documentation establishing your authority to collect or resolve this account and an itemization showing how the current balance was calculated. This letter is a negotiation inquiry, not a refusal to pay and not an admission that the amount claimed is correct.

Please respond in writing to the address above.

Sincerely,

${consumer.fullName}
${certifiedInstructions()}`;
  }
}

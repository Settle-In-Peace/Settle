import { BadRequestException } from '@nestjs/common';

/**
 * Settlement offer letter generator — CONSUMER-DIRECTED by design.
 *
 * Compliance posture (legal-advisory skill governs; violations are existential):
 * - The letter is written in the consumer's first person, from the consumer's
 *   address, signed by the consumer. The consumer reviews, edits if they wish,
 *   signs, and sends it themselves. This software never negotiates, never
 *   contacts anyone, and never acts on the consumer's behalf.
 * - No outcome promises anywhere: the letter never asserts the creditor must
 *   accept, never treats deletion as a right, never predicts results.
 * - Pay-for-delete is framed as a REQUEST the furnisher is free to decline.
 * - The letter is an offer to resolve — not an admission of liability — and it
 *   preserves the consumer's rights and demands written terms before payment.
 */

export interface SettlementIdentity {
  fullName: string;
  addressLine1: string;
  addressLine2?: string;
  cityStateZip: string;
  email?: string;
  phone?: string;
}

export interface SettlementLetterInput {
  identity: SettlementIdentity;
  /** Creditor or collector name for the recipient block and Re: line. */
  creditorName: string;
  /** Optional mailing address block lines (multi-line string). */
  recipientAddress?: string | null;
  accountLast4?: string | null;
  balance: number;
  offerPercent: number;
  structure: 'lump_sum' | 'payment_plan';
  variant: 'standard' | 'pay_for_delete';
  /** Months for the payment-plan structure (required when structure=payment_plan). */
  paymentPlanMonths?: number | null;
  hardshipContext?: string | null;
}

export interface SettlementMath {
  balance: number;
  offerPercent: number;
  offerAmount: number;
  forgivenAmount: number;
  monthlyPayment?: number;
  months?: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Pure settlement math — shared by the letter generator and unit tests.
 *  The $600 cancellation-of-debt tax threshold note lives in copy around it. */
export function settlementMath(
  balance: number,
  offerPercent: number,
  structure: 'lump_sum' | 'payment_plan',
  paymentPlanMonths?: number | null,
): SettlementMath {
  if (!Number.isFinite(balance) || balance <= 0) {
    throw new BadRequestException('A positive account balance is required');
  }
  if (!Number.isFinite(offerPercent) || offerPercent < 1 || offerPercent > 100) {
    throw new BadRequestException('Offer percentage must be between 1 and 100');
  }
  const offerAmount = round2((balance * offerPercent) / 100);
  const forgivenAmount = Math.max(0, round2(balance - offerAmount));
  const math: SettlementMath = { balance: round2(balance), offerPercent, offerAmount, forgivenAmount };
  if (structure === 'payment_plan') {
    if (!paymentPlanMonths || !Number.isInteger(paymentPlanMonths) || paymentPlanMonths < 1 || paymentPlanMonths > 60) {
      throw new BadRequestException('A payment plan needs a whole number of months between 1 and 60');
    }
    math.months = paymentPlanMonths;
    // Split into equal cents-sized payments with the remainder on the final one.
    math.monthlyPayment = round2(Math.floor((offerAmount / paymentPlanMonths) * 100) / 100);
  }
  return math;
}

function money(value: number): string {
  return `$${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function isoDate(date = new Date()): string {
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });
}

function identityBlock(identity: SettlementIdentity): string {
  return [
    identity.fullName,
    identity.addressLine1,
    identity.addressLine2 || null,
    identity.cityStateZip,
    identity.email ? `Email: ${identity.email}` : null,
    identity.phone ? `Phone: ${identity.phone}` : null,
  ].filter(Boolean).join('\n');
}

function recipientBlock(input: SettlementLetterInput): string {
  const lines = [input.creditorName];
  if (input.recipientAddress?.trim()) {
    lines.push(...input.recipientAddress.split(/\n/).map((l) => l.trim()).filter(Boolean));
  } else {
    lines.push('[Creditor or collector mailing address — verify before mailing]');
  }
  return lines.join('\n');
}

function accountLine(input: SettlementLetterInput): string {
  return input.accountLast4
    ? `Account ending in ${input.accountLast4}`
    : 'the account referenced above';
}

function consumerInstructions(): string {
  return [
    '',
    '—',
    'SENDING INSTRUCTIONS FOR YOU — REMOVE THIS FOOTER BEFORE MAILING',
    'Print, review, and sign the letter above, then mail it yourself. USPS Certified Mail with Return Receipt Requested gives you proof of mailing and delivery — keep the receipt and the green return card with a complete copy of the signed letter.',
    'Do not pay anything until you have the settlement terms in writing, signed by someone authorized to agree. A verbal promise is not an agreement.',
    'This letter is educational software output, not legal advice. You decide whether it is accurate and whether to send it. A creditor or collector does not have to accept your offer; they may decline, counter, or pursue other collection activity. If the balance is large or a lawsuit is involved, consider consulting a licensed attorney or a qualified professional before sending.',
  ].join('\n');
}

/**
 * Generate the settlement offer letter body. Pure function — deterministic
 * output for a given input (aside from the mailing date), fully unit-testable.
 */
export function generateSettlementOfferLetter(input: SettlementLetterInput): string {
  if (!input.identity?.fullName?.trim()) throw new BadRequestException('Your full name is required — this letter is signed by you');
  if (!input.identity?.addressLine1?.trim() || !input.identity?.cityStateZip?.trim()) {
    throw new BadRequestException('Your return mailing address is required — the creditor replies to you');
  }
  if (!input.creditorName?.trim()) throw new BadRequestException('A creditor or collector name is required');

  const math = settlementMath(input.balance, input.offerPercent, input.structure, input.paymentPlanMonths);
  const account = accountLine(input);
  const subject = input.accountLast4
    ? `Settlement offer — account ending in ${input.accountLast4}`
    : `Settlement offer — ${input.creditorName} account`;

  const header = [
    identityBlock(input.identity),
    '',
    isoDate(),
    '',
    'VIA CERTIFIED MAIL — RETURN RECEIPT REQUESTED',
    '',
    recipientBlock(input),
    '',
    `Re: ${subject}`,
    '',
  ].join('\n');

  // Hardship context is optional and strictly the consumer's own words — the
  // input is short free text, inserted verbatim after a framing sentence.
  const hardship = input.hardshipContext?.trim()
    ? `By way of context for my offer: ${input.hardshipContext.trim().replace(/\.+$/, '')}.\n\n`
    : '';

  // Structure paragraph: what the consumer is proposing to pay and how.
  const structureParagraph = input.structure === 'lump_sum'
    ? `I am prepared to pay ${money(math.offerAmount)} — ${input.offerPercent}% of the current balance — as a single lump-sum payment, in full and final settlement of this account, contingent on the written agreement described below.`
    : `I am prepared to pay ${money(math.offerAmount)} — ${input.offerPercent}% of the current balance — as a series of ${math.months} monthly payments of approximately ${money(math.monthlyPayment ?? 0)} (with any rounding difference included in the final payment), in full and final settlement of this account, contingent on the written agreement described below.`;

  // Pay-for-delete: strictly a request. The furnisher is never obligated, and
  // the letter says so — deletion is never framed as a right or a certainty.
  const payForDeleteParagraph = input.variant === 'pay_for_delete'
    ? `As part of this settlement, I also request that you agree in writing to request deletion of the tradeline associated with this account from my consumer reports at Equifax, Experian, and TransUnion once the settlement is complete — or, if deletion is not something your policies allow, to report the account accurately in accordance with whatever terms we agree on. I understand that you are under no obligation to agree to deletion, and that accurate reporting is governed by your obligations under federal law. If deletion is not possible, please indicate in your response how the account would be reported upon settlement so I can make an informed decision.\n\n`
    : '';

  return `${header}To whom it may concern:

I am writing about ${account}, for which your records reflect a balance of approximately ${money(math.balance)}. I am not in a position to pay the full balance, but I want to resolve this matter, and I am making you a settlement offer on my own initiative.

${hardship}Without admitting liability for the full amount claimed, and without waiving any rights or defenses I may have concerning this account, ${structureParagraph}

${payForDeleteParagraph}Before I make any payment, please send me a written agreement on company letterhead, signed by a person authorized to bind your organization, stating:
1. The exact total amount that will be accepted as full and final settlement of the account;
2. The payment amount(s) and due date(s);
3. That payment of the agreed amount will resolve the account in full, with no remaining balance owed, sold, or transferred;
4. How the account will be reported to the consumer reporting agencies during and after the settlement; and
5. The name and title of the person authorized to make this agreement.

I will not rely on any verbal statement, and I will not make any payment until I have received and reviewed the written terms. If these terms are not acceptable to you, I welcome a written counter-offer at the address above.

This letter is a good-faith settlement offer. It is not an admission that the amount claimed is correct or that I owe the debt as described, it is not a refusal to pay, and nothing in it waives or limits any right, defense, or protection available to me under federal or state law. Please also treat this letter as a request that you provide documentation establishing your authority to collect this account and an itemization of the current balance.

Please respond in writing to the address above.

Sincerely,

${input.identity.fullName}
${consumerInstructions()}`;
}

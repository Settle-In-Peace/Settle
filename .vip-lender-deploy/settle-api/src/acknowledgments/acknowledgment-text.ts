/**
 * Canonical consumer acknowledgment text — the single server-side source of
 * truth for what dispute-engine users affirm before letters are generated.
 *
 * VERSIONING: bump ACKNOWLEDGMENT_TEXT_VERSION whenever any wording below
 * changes. Signed rows are immutable; a user whose latest signature is on an
 * older version is treated as unsigned and asked to sign the new text. Never
 * edit a version's meaning in place — bump instead.
 *
 * COMPLIANCE CONSTRAINTS (binding): this is an acknowledgment of facts, not
 * a contract. It must never contain a waiver of legal rights, arbitration
 * language, CROA credit-repair-organization contract language, or any
 * outcome promise. Do not add any of those here.
 */
export const ACKNOWLEDGMENT_TEXT_VERSION = 'v1';

export const ACKNOWLEDGMENT_DOCUMENT_ID = 'consumer-acknowledgment';

export const ACKNOWLEDGMENT_TITLE =
  'Settle In Peace Consumer Acknowledgment';

/** The four statements the signer affirms — each requires its own separate,
 *  affirmative checkbox click in the UI, and all four must be true in the
 *  sign request. They are written first-person because the signer is the one
 *  acknowledging them. */
export const ACKNOWLEDGMENT_STATEMENTS: string[] = [
  'Settle In Peace is self-service software, not a credit repair company, law firm, or financial advisor',
  'No one has promised me my credit score will improve, and no outcome is guaranteed',
  'I review every letter myself and I decide what to send',
  'I understand I have the right to dispute inaccurate items myself, for free, directly with the credit bureaus',
];

export const ACKNOWLEDGMENT_INTRO =
  'Before using the dispute letter generator, please read and acknowledge each statement below. Your acknowledgment is recorded with your typed name, the date and time, and your IP address, and is kept as a compliance record.';

export const ACKNOWLEDGMENT_CLOSING =
  'This is an acknowledgment of facts only. It is not a contract, does not waive any of your legal rights, and does not obligate you to purchase anything.';

/**
 * Compose the exact canonical text the signer affirmed. Composed server-side
 * at sign time — never accepted from the client — and stored verbatim on the
 * audit row (document_text) so the signed artifact can be re-hashed and the
 * signer can review exactly what they signed.
 */
export function composeAcknowledgmentText(signerName: string): string {
  const lines = [
    ACKNOWLEDGMENT_TITLE,
    `Text version: ${ACKNOWLEDGMENT_TEXT_VERSION}`,
    '',
    ACKNOWLEDGMENT_INTRO,
    '',
    ...ACKNOWLEDGMENT_STATEMENTS.map(
      (statement, i) => `[X] ${i + 1}. ${statement}`,
    ),
    '',
    ACKNOWLEDGMENT_CLOSING,
    '',
    `Signed electronically by: ${signerName}`,
  ];
  return lines.join('\n');
}

import { isValidTransition, NEGOTIATION_TRANSITIONS } from './settlement.service';
import { SettlementNegotiationStatus } from '../entities/settlement-negotiation.entity';

describe('negotiation status workflow', () => {
  it('follows the forward happy path', () => {
    const path: SettlementNegotiationStatus[] = [
      'not_started', 'offer_drafted', 'offer_sent', 'awaiting_response',
      'counter_received', 'agreement_in_writing', 'settled',
    ];
    for (let i = 0; i < path.length - 1; i++) {
      expect(isValidTransition(path[i], path[i + 1])).toBe(true);
    }
  });

  it('rejects skipping ahead', () => {
    expect(isValidTransition('not_started', 'offer_sent')).toBe(false);
    expect(isValidTransition('not_started', 'settled')).toBe(false);
    expect(isValidTransition('offer_drafted', 'agreement_in_writing')).toBe(false);
  });

  it('allows declined and stalled once an offer is in flight', () => {
    expect(isValidTransition('offer_sent', 'declined')).toBe(true);
    expect(isValidTransition('awaiting_response', 'stalled')).toBe(true);
    expect(isValidTransition('counter_received', 'declined')).toBe(true);
  });

  it('does not allow declined/stalled before any offer is sent', () => {
    expect(isValidTransition('not_started', 'declined')).toBe(false);
    expect(isValidTransition('offer_drafted', 'stalled')).toBe(false);
  });

  it('allows reopening a new offer round from counter/declined/stalled', () => {
    expect(isValidTransition('counter_received', 'offer_drafted')).toBe(true);
    expect(isValidTransition('declined', 'offer_drafted')).toBe(true);
    expect(isValidTransition('stalled', 'offer_drafted')).toBe(true);
  });

  it('settled is terminal', () => {
    expect(NEGOTIATION_TRANSITIONS.settled).toEqual([]);
    expect(isValidTransition('settled', 'offer_drafted')).toBe(false);
  });

  it('allows idempotent same-status saves', () => {
    for (const status of Object.keys(NEGOTIATION_TRANSITIONS) as SettlementNegotiationStatus[]) {
      expect(isValidTransition(status, status)).toBe(true);
    }
  });

  it('covers every status in the transition table', () => {
    const statuses: SettlementNegotiationStatus[] = [
      'not_started', 'offer_drafted', 'offer_sent', 'awaiting_response',
      'counter_received', 'agreement_in_writing', 'settled', 'declined', 'stalled',
    ];
    for (const s of statuses) {
      expect(NEGOTIATION_TRANSITIONS).toHaveProperty(s);
    }
  });
});

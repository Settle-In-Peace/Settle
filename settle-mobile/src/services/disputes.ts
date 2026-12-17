// Dispute engine — mirrors /dashboard/disputes on settle-web.
// Endpoints are all JWT-scoped; the API owns analysis + letter generation,
// the app is a thin board + packet viewer.

import { api } from './api';

export type DisputeItemType =
  | 'collection'
  | 'chargeoff'
  | 'late_payment'
  | 'public_record'
  | 'medical'
  | 'inquiry'
  | 'other';

export type DisputeItemStatus =
  | 'identified'
  | 'letter_ready'
  | 'mailed'
  | 'investigating'
  | 'resolved_deleted'
  | 'resolved_verified'
  | 'resolved_updated'
  | 'no_response';

export type DisputeStrategy = 'factual_dispute' | 'goodwill' | 'pay_for_delete';

export interface DisputeItem {
  id: string;
  furnisherName: string;
  accountLast4?: string;
  itemType: DisputeItemType;
  bureaus: string[];
  balance?: number;
  dateReported?: string;
  dateOpened?: string;
  lastPaymentDate?: string;
  status: DisputeItemStatus;
  strategy: DisputeStrategy;
  reasonCodes: string[];
  siExplanation?: string;
  notes?: string;
}

export interface DisputeRound {
  id: string;
  roundNumber: number;
  status: 'draft' | 'sent' | 'completed';
  sentAt?: string;
  responseDeadline?: string;
}

export interface DisputeSummary {
  totalItems: number;
  counts: Record<string, number>;
  itemsDeleted: number;
  aggregateDeletedItems: number;
  activeRounds: DisputeRound[];
  upcomingDeadlines: { id: string; roundNumber: number; responseDeadline: string }[];
}

export interface DisputeLetter {
  id: string;
  itemId: string;
  roundId: string;
  bureau?: string;
  letterType: string;
  body: string;
  createdAt: string;
  item?: DisputeItem | null;
}

export interface ManualDisputeInput {
  furnisherName: string;
  accountLast4?: string;
  itemType?: DisputeItemType;
  bureaus?: string[];
  balance?: number | null;
  dateReported?: string;
  dateOpened?: string;
  lastPaymentDate?: string;
  notes?: string;
  userAssertion?: 'never_mine' | 'not_authorized' | 'incorrect_balance' | 'incorrect_dates' | 'not_late';
}

export interface ConsumerIdentity {
  fullName: string;
  addressLine1: string;
  addressLine2?: string;
  cityStateZip: string;
  dateOfBirth?: string;
  ssnLast4?: string;
  email?: string;
  phone?: string;
}

export const TERMINAL_STATUSES: DisputeItemStatus[] = [
  'resolved_deleted',
  'resolved_verified',
  'resolved_updated',
  'no_response',
];

export const STATUS_LABELS: Record<DisputeItemStatus, string> = {
  identified: 'Identified',
  letter_ready: 'Letter ready',
  mailed: 'Mailed',
  investigating: 'Investigating',
  resolved_deleted: 'Deleted',
  resolved_verified: 'Verified',
  resolved_updated: 'Updated',
  no_response: 'No response',
};

export const STRATEGY_LABELS: Record<DisputeStrategy, string> = {
  factual_dispute: 'Factual dispute',
  goodwill: 'Goodwill',
  pay_for_delete: 'Pay-for-delete',
};

export async function fetchDisputeSummary(): Promise<DisputeSummary | null> {
  const res = await api.get<DisputeSummary>('/disputes/summary');
  return res.data || null;
}

export async function fetchDisputeItems(): Promise<DisputeItem[]> {
  const res = await api.get<DisputeItem[]>('/disputes/items');
  return Array.isArray(res.data) ? res.data : [];
}

export async function createDisputeItem(input: ManualDisputeInput): Promise<DisputeItem> {
  const res = await api.post<DisputeItem>('/disputes/items', input);
  return res.data;
}

export async function updateDisputeItem(
  id: string,
  patch: Partial<ManualDisputeInput> & { strategy?: DisputeStrategy; status?: DisputeItemStatus },
): Promise<DisputeItem> {
  const res = await api.patch<DisputeItem>(`/disputes/items/${id}`, patch);
  return res.data;
}

export async function deleteDisputeItem(id: string): Promise<void> {
  await api.delete(`/disputes/items/${id}`);
}

export async function recordOutcome(
  id: string,
  outcome: DisputeItemStatus,
  notes?: string,
): Promise<DisputeItem> {
  const res = await api.post<DisputeItem>(`/disputes/items/${id}/outcome`, { outcome, notes });
  return res.data;
}

export async function analyzeDisputes(body: {
  importId?: string;
  bureau?: string;
  items?: ManualDisputeInput[];
}): Promise<{ count: number; items: DisputeItem[]; disclaimer: string }> {
  const res = await api.post('/disputes/analyze', body, { timeout: 180_000 });
  return res.data;
}

export async function fetchRounds(): Promise<DisputeRound[]> {
  const res = await api.get<DisputeRound[]>('/disputes/rounds');
  return Array.isArray(res.data) ? res.data : [];
}

export async function createRound(): Promise<DisputeRound> {
  const res = await api.post<DisputeRound>('/disputes/rounds', {});
  return res.data;
}

export async function generateRound(
  roundId: string,
  consumer: ConsumerIdentity,
  itemIds?: string[],
): Promise<{ letters: DisputeLetter[] }> {
  const res = await api.post(`/disputes/rounds/${roundId}/generate`, { consumer, itemIds }, { timeout: 180_000 });
  return res.data;
}

export async function fetchPacket(roundId: string): Promise<{ round: DisputeRound; letters: DisputeLetter[] }> {
  const res = await api.get(`/disputes/rounds/${roundId}/packet`);
  return res.data;
}

export async function markRoundSent(roundId: string): Promise<DisputeRound> {
  const res = await api.post<DisputeRound>(`/disputes/rounds/${roundId}/mark-sent`, {});
  return res.data;
}

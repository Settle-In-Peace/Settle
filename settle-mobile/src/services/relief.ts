// Relief paths — public catalog + authenticated letter generator.
// Mirrors /relief-options on settle-web.

import { api } from './api';

export type LetterType = 'debt-validation' | 'cease-communication' | 'hardship-request' | 'cfpb-complaint';

export interface ReliefPath {
  key: string;
  title: string;
  summary?: string;
  actions?: { label: string; href?: string; type?: string }[];
  [key: string]: unknown;
}

export interface GeneratedLetter {
  subject?: string;
  body: string;
  instructions?: string[];
  [key: string]: unknown;
}

export interface LetterInput {
  senderName: string;
  senderAddress: string;
  senderCityStateZip: string;
  creditorName: string;
  collectorName?: string;
  accountRef?: string;
  amountReferenced?: string;
  productCategory?: string;
  issueSummary?: string;
  desiredResolution?: string;
  companyContactDate?: string;
}

export async function fetchReliefPaths(): Promise<ReliefPath[]> {
  const res = await api.get<ReliefPath[]>('/relief-paths');
  return Array.isArray(res.data) ? res.data : [];
}

export async function fetchReliefPath(key: string): Promise<ReliefPath> {
  const res = await api.get<ReliefPath>(`/relief-paths/${key}`);
  return res.data;
}

export async function generateLetter(type: LetterType, input: LetterInput): Promise<GeneratedLetter> {
  const res = await api.post<GeneratedLetter>('/relief-paths/letters', { type, ...input });
  return res.data;
}

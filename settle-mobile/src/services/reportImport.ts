// Credit report import — on web, pdf.js extracts text client-side and the API
// receives plain text only. On mobile the picker lands the PDF here and we
// extract text the same way (no file ever hits the server).

import { api } from './api';

export interface ParsedTradeline {
  creditor: string;
  accountType: string;
  accountNumberMasked?: string | null;
  balance?: number | null;
  originalAmount?: number | null;
  status?: string | null;
  paymentStatus?: string | null;
  dateOpened?: string | null;
  lastPaymentDate?: string | null;
  notes?: string;
}

export interface ReportImportRecord {
  id: string;
  bureau?: string;
  status: 'parsed' | 'confirmed' | 'failed' | string;
  tradelines?: ParsedTradeline[];
  confirmedAt?: string;
  createdAt?: string;
}

export async function parseReport(text: string, bureauHint?: string): Promise<ReportImportRecord> {
  const res = await api.post<ReportImportRecord>('/report-import/parse', { text, bureauHint }, { timeout: 180_000 });
  return res.data;
}

export async function listImports(): Promise<ReportImportRecord[]> {
  const res = await api.get<ReportImportRecord[]>('/report-import');
  return Array.isArray(res.data) ? res.data : [];
}

export async function confirmImport(
  id: string,
  tradelines: { creditor: string; accountType: string; balance?: number | null; originalAmount?: number | null; status?: string | null; notes?: string }[],
): Promise<ReportImportRecord> {
  const res = await api.post<ReportImportRecord>(`/report-import/${id}/confirm`, { tradelines });
  return res.data;
}

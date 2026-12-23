// Credit monitoring — mirrors /dashboard/credit on settle-web.
// Enrollment records FCRA consent evidence server-side.

import { api } from './api';

export interface MonitorEnrollment {
  id: string;
  status: 'pending' | 'active' | 'paused' | 'cancelled' | string;
  memberEmail: string;
  provider: string;
  lastPulledAt?: string;
}

export interface MonitorSnapshot {
  id: string;
  pulledAt: string;
  score?: number;
  scoreModel?: string;
  bureau?: string;
  tradelineCount: number;
}

export interface MonitorAlert {
  id: string;
  alertType: string;
  severity: 'info' | 'warning' | 'critical' | string;
  payload?: Record<string, unknown>;
  readAt?: string;
  createdAt?: string;
}

export interface MonitorStatus {
  enrolled: boolean;
  enrollment?: MonitorEnrollment;
  latestSnapshot?: MonitorSnapshot;
  unreadAlerts?: number;
}

export async function fetchMonitoringStatus(): Promise<MonitorStatus | null> {
  const res = await api.get<MonitorStatus>('/credit-monitoring/status');
  return res.data || null;
}

export async function enrollMonitoring(consentLanguage: string): Promise<{
  enrollment: MonitorEnrollment;
  memberActive: boolean;
  guidance?: string;
}> {
  const res = await api.post('/credit-monitoring/enroll', {
    method: 'web_form',
    consentLanguage,
  });
  return res.data;
}

export async function cancelMonitoring(): Promise<{
  enrollment: MonitorEnrollment;
  message?: string;
}> {
  const res = await api.post('/credit-monitoring/cancel', {});
  return res.data;
}

export async function fetchSnapshots(): Promise<MonitorSnapshot[]> {
  const res = await api.get<MonitorSnapshot[]>('/credit-monitoring/snapshots');
  return Array.isArray(res.data) ? res.data : [];
}

export async function fetchAlerts(unreadOnly = false): Promise<MonitorAlert[]> {
  const res = await api.get<MonitorAlert[]>('/credit-monitoring/alerts', {
    params: unreadOnly ? { unread: '1' } : {},
  });
  return Array.isArray(res.data) ? res.data : [];
}

export async function markAlertRead(id: string): Promise<void> {
  await api.post(`/credit-monitoring/alerts/${id}/read`, {});
}

export async function refreshMonitoring(): Promise<MonitorSnapshot> {
  const res = await api.post<MonitorSnapshot>('/credit-monitoring/refresh', {});
  return res.data;
}

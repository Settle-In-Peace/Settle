import { createJsonApiClient } from '@settle/shared-sdk/auth';
import { clearAuth, getStoredRefreshToken, storeRefreshToken } from './authUtils';
import { getToken, setToken } from './auth';

import { API_URL } from './apiUrl';
export { API_URL };

type ApiData = Record<string, unknown>;

let refreshingPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  if (refreshingPromise) return refreshingPromise;

  refreshingPromise = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) throw new Error('Refresh failed');
      const data = await response.json();
      if (!data.accessToken) throw new Error('No access token returned');
      setToken(data.accessToken);
      if (data.refreshToken) storeRefreshToken(data.refreshToken);
      return data.accessToken as string;
    } catch {
      clearAuth();
      return null;
    } finally {
      refreshingPromise = null;
    }
  })();

  return refreshingPromise;
}

function api(token?: string) {
  return createJsonApiClient({
    getBaseUrl: () => API_URL,
    getToken: () => token ?? getToken(),
    onUnauthorized: () => {}, // handled by authenticatedApi wrapper
  });
}

function isUnauthorizedError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (err as Error & { status?: number }).status === 401 || err.message === 'Unauthorized';
}

function accessTokenExpiring(token: string): boolean {
  try {
    const part = token.split('.')[1];
    if (!part) return false;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const payload = JSON.parse(atob(base64)) as { exp?: number };
    // Refresh a little early so the first expired request never hits the API
    // (and never shows up as a noisy-but-recovered 401 in the owner's console).
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now() + 30_000;
  } catch {
    return false;
  }
}

export async function getValidAccessToken(): Promise<string | null> {
  const token = getToken();
  if (!token) return null;
  if (!accessTokenExpiring(token)) return token;
  const refreshed = await refreshAccessToken();
  if (!refreshed) clearAuth();
  return refreshed;
}

function authenticatedApi(token: string) {
  if (!token) throw new Error('You must be signed in to access this resource.');
  return async function jsonApiCallWithRefresh<T>(endpoint: string, options?: RequestInit): Promise<T> {
    let authToken = token;
    if (accessTokenExpiring(authToken)) {
      authToken = (await refreshAccessToken()) ?? authToken;
    }

    try {
      return await api(authToken)<T>(endpoint, options);
    } catch (err) {
      if (isUnauthorizedError(err)) {
        const newToken = await refreshAccessToken();
        if (newToken) {
          return await api(newToken)<T>(endpoint, options);
        }
        // Session truly dead — clear and bounce to login. Other HTTP errors
        // (402 paywall, 403 forbidden, 5xx) are NOT auth failures: they
        // propagate to the caller so pages can render the right UX instead
        // of nuking the session.
        clearAuth();
        if (typeof window !== 'undefined') window.location.href = '/login';
      }
      throw err;
    }
  };
}

export function getAuthenticatedApi() {
  return authenticatedApi(getToken() ?? '');
}
export function login(email: string, password: string) {
  return api()<ApiData>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}
export function register(userData: ApiData) {
  return api()<ApiData>('/auth/register', { method: 'POST', body: JSON.stringify(userData) });
}
export function forgotPassword(email: string) {
  return api()<ApiData>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
}
export function resetPassword(token: string, password: string) {
  return api()<ApiData>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password, confirmPassword: password }),
  });
}
export function getProfile(token: string) {
  return authenticatedApi(token)<ApiData>('/auth/profile', { method: 'GET' });
}
export function updateProfile(token: string, data: ApiData) {
  return authenticatedApi(token)<ApiData>('/auth/profile', { method: 'PUT', body: JSON.stringify(data) });
}

// Assessment / leads
export function submitAssessment(data: ApiData) {
  return api()<ApiData>('/leads/assessment', { method: 'POST', body: JSON.stringify(data) });
}
export function getUserLeads(token: string) {
  return authenticatedApi(token)<ApiData[]>('/leads/my-leads', { method: 'GET' });
}
export function getLeadById(token: string, id: string) {
  return authenticatedApi(token)<ApiData>(`/leads/${id}/details`, { method: 'GET' });
}

// Providers
export function getProviders(token?: string) {
  return api(token)<ApiData[]>('/providers', { method: 'GET' });
}
export function compareProviders(leadId: string, token?: string | null) {
  return api(token ?? undefined)<ApiData[]>(`/matching/recommended/${leadId}`, { method: 'GET' });
}
export function signupAsProvider(data: ApiData) {
  return api()<ApiData>('/providers/signup', { method: 'POST', body: JSON.stringify(data) });
}
export function enrollAsProvider(data: ApiData) {
  return api()<ApiData>('/providers/enroll', { method: 'POST', body: JSON.stringify(data) });
}
export function getProviderPublicCount() {
  return api()<{ active: number }>('/providers/public/count', { method: 'GET' });
}
export function setProviderPassword(token: string, password: string) {
  return api()<ApiData>('/providers/set-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

// Debts
export function getDebts(token: string) {
  return authenticatedApi(token)<ApiData[]>('/debts', { method: 'GET' });
}
export function createDebt(token: string, data: ApiData) {
  return authenticatedApi(token)<ApiData>('/debts', { method: 'POST', body: JSON.stringify(data) });
}
export function updateDebt(token: string, id: string, data: ApiData) {
  return authenticatedApi(token)<ApiData>(`/debts/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}
export function deleteDebt(token: string, id: string) {
  return authenticatedApi(token)<ApiData>(`/debts/${id}`, { method: 'DELETE' });
}

// Provider portal
export function getPortalLeads(token: string) {
  return authenticatedApi(token)<ApiData[]>('/matching/matched-leads', { method: 'GET' });
}
export function purchaseLead(token: string, leadId: string) {
  return authenticatedApi(token)<ApiData>(`/leads/${leadId}/purchase`, { method: 'POST' });
}
export function declineLead(token: string, leadId: string) {
  return authenticatedApi(token)<ApiData>(`/matching/${leadId}/decline`, { method: 'POST' });
}
export function getProviderBilling(token: string) {
  return authenticatedApi(token)<ApiData>('/providers/portal/stats', { method: 'GET' });
}
export function createCheckoutSession(token: string, packageType: number) {
  return authenticatedApi(token)<ApiData>('/stripe/checkout', {
    method: 'POST',
    body: JSON.stringify({ credits: packageType }),
  });
}

export type CoachingTierId = 'basic' | 'pro';

export async function createCoachingCheckoutSession(token: string, returnUrl: string, tier?: CoachingTierId) {
  return authenticatedApi(token)<{ url: string; sessionId: string }>('/stripe/coaching/checkout', {
    method: 'POST',
    body: JSON.stringify({ returnUrl, ...(tier ? { tier } : {}) }),
  });
}

export function createLeadCheckoutSession(token: string, leadId: string) {
  return authenticatedApi(token)<{ url: string; sessionId: string }>('/stripe/lead-checkout', {
    method: 'POST',
    body: JSON.stringify({ leadId }),
  });
}

export function createProviderSubscriptionSession(token: string, tierId: string) {
  return authenticatedApi(token)<{ url: string; sessionId: string }>('/stripe/provider-subscription', {
    method: 'POST',
    body: JSON.stringify({ tierId }),
  });
}

export function createBillingPortalSession(token: string) {
  return authenticatedApi(token)<{ url: string }>('/stripe/billing-portal', { method: 'POST' });
}

// Billing / deposits
export function submitDeposit(token: string, data: { amount: number; method: string; reference?: string; notes?: string }) {
  return authenticatedApi(token)<{ id: string; status: string }>('/billing/deposits', { method: 'POST', body: JSON.stringify(data) });
}

export function getMyDeposits(token: string, status?: string) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return authenticatedApi(token)<any[]>(`/billing/deposits${qs}`, { method: 'GET' });
}

export function getAdminDeposits(token: string, status?: string) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return authenticatedApi(token)<any[]>(`/billing/admin/deposits${qs}`, { method: 'GET' });
}

export function approveDeposit(token: string, id: string) {
  return authenticatedApi(token)<{ id: string; status: string }>(`/billing/admin/deposits/${id}/approve`, { method: 'POST' });
}

export function rejectDeposit(token: string, id: string, reason?: string) {
  return authenticatedApi(token)<{ id: string; status: string }>(`/billing/admin/deposits/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function manualDeposit(token: string, data: { providerId: string; amount: number; method: string; reference?: string; notes?: string }) {
  return authenticatedApi(token)<any>('/billing/admin/deposits', { method: 'POST', body: JSON.stringify(data) });
}

export function runBillingRenewals(token: string) {
  return authenticatedApi(token)<{ success: boolean }>('/billing/admin/run-renewals', { method: 'POST' });
}

// Matching
export function getMatches(token: string) {
  return authenticatedApi(token)<ApiData[]>('/matching/history', { method: 'GET' });
}
export function getMatchById(token: string, id: string) {
  return authenticatedApi(token)<ApiData>(`/matching/${id}`, { method: 'GET' });
}

export interface BudgetExpense {
  id?: string;
  name: string;
  amount: number;
  category: string;
  recurring?: boolean;
}

export interface Budget {
  id: string;
  monthlyIncome: number;
  expenses: BudgetExpense[];
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  type: 'debt_payoff' | 'savings' | 'emergency_fund';
  deadline?: string;
  completed: boolean;
}

export interface CoachingSubscriptionStatus {
  status: string;
  active: boolean;
  stripeSubscriptionId: string | null;
  startedAt: string | null;
  canceledAt: string | null;
}

export interface CoachingDashboard {
  /** False when the subscription gate locked the payload (budgets/goals empty). */
  entitled?: boolean;
  budgets: Budget[];
  goals: Goal[];
  subscription: CoachingSubscriptionStatus;
  summary: { totalMonthlyIncome: number; totalMonthlyExpenses: number; netMonthly: number; activeGoals: number; completedGoals: number; totalGoals: number };
}

export interface BudgetPayload { monthlyIncome: number; expenses?: BudgetExpense[]; }
export interface GoalPayload { title: string; targetAmount: number; currentAmount?: number; type?: Goal['type']; deadline?: string; }

function coachingApi() { return authenticatedApi(getToken() ?? ''); }
export function getCoachingSubscription() { return coachingApi()<CoachingSubscriptionStatus>('/coaching/subscription', { method: 'GET' }); }
export function getCoachingDashboard() { return coachingApi()<CoachingDashboard>('/coaching/dashboard', { method: 'GET' }); }
export function getBudgets() { return coachingApi()<Budget[]>('/coaching/budgets', { method: 'GET' }); }
export function createBudget(data: BudgetPayload) { return coachingApi()<Budget>('/coaching/budgets', { method: 'POST', body: JSON.stringify(data) }); }
export function updateBudget(id: string, data: BudgetPayload) { return coachingApi()<Budget>(`/coaching/budgets/${id}`, { method: 'PUT', body: JSON.stringify(data) }); }
export function deleteBudget(id: string) { return coachingApi()<{ success: boolean }>(`/coaching/budgets/${id}`, { method: 'DELETE' }); }
export function getGoals() { return coachingApi()<Goal[]>('/coaching/goals', { method: 'GET' }); }
export function createGoal(data: GoalPayload) { return coachingApi()<Goal>('/coaching/goals', { method: 'POST', body: JSON.stringify(data) }); }
export function updateGoalProgress(id: string, currentAmount: number) { return coachingApi()<Goal>(`/coaching/goals/${id}/progress`, { method: 'PUT', body: JSON.stringify({ currentAmount }) }); }
export function deleteGoal(id: string) { return coachingApi()<{ success: boolean }>(`/coaching/goals/${id}`, { method: 'DELETE' }); }

// ── Credit bureau (MyFreeScoreNow) — sales/admin only ────────────────────
// Mirrors the `credit` namespace added to `createSettleApi` in shared-sdk.
function creditApi() { return authenticatedApi(getToken() ?? ''); }

export interface CreditProviderStatus {
  provider: string;
  configured: boolean;
  environment: 'sandbox' | 'production';
  products: string[];
}

export interface CreditReportSummary {
  id: string;
  collectionAccountId: string;
  provider: string;
  status: 'pending' | 'success' | 'failed' | 'manual';
  creditScore?: number;
  reportDate?: string;
  accounts?: Record<string, any>[];
  inquiries?: Record<string, any>[];
  publicRecords?: Record<string, any>[];
  warnings?: string[];
  notes?: string;
  createdAt: string;
}

export interface PullCreditPayload {
  firstName: string;
  lastName: string;
  ssn?: string;
  dateOfBirth?: string;
  streetAddress?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  email?: string;
  pullType: 'soft' | 'hard';
  product: 'credit_snapshot' | 'funding_snapshot' | '3b_report';
  permissiblePurpose: string;
  consent: {
    grantedAt: string;
    method: 'web_form' | 'phone' | 'paper' | 'imported';
    ipAddress?: string;
    userAgent?: string;
    consentLanguage?: string;
  };
  referenceId?: string;
  collectionAccountId?: string;
}

/** Provider config status — safe to call even when MFSN is unconfigured. */
export function getCreditProviderStatus() {
  return creditApi()<CreditProviderStatus>('/credit-bureau/status', { method: 'GET' });
}
export function pullCreditReport(payload: PullCreditPayload) {
  return creditApi()<{ report: CreditReportSummary; result: any }>('/credit-bureau/pull', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
export function getCreditReports(collectionAccountId: string) {
  return creditApi()<CreditReportSummary[]>(
    `/credit-bureau/accounts/${collectionAccountId}/reports`,
    { method: 'GET' },
  );
}
export function getCreditReport(id: string) {
  return creditApi()<CreditReportSummary>(`/credit-bureau/reports/${id}`, { method: 'GET' });
}

// ── High-risk payment processors (NMI / AuthNet / Stripe fallback) ────────
// Card data NEVER touches settle-api — charges use single-use processor
// tokens produced by hosted fields (NMI Collect.js / AuthNet Accept.js).
function paymentsApi() { return authenticatedApi(getToken() ?? ''); }

export interface HostedFieldsConfig {
  kind: 'collectjs' | 'acceptjs' | 'stripejs' | string;
  scriptUrl: string;
  tokenizationKey?: string;
  clientKey?: string;
  apiLoginId?: string;
  variant?: string;
}

export interface ProcessorStatusEntry {
  name: 'nmi' | 'authorizenet' | 'stripe' | string;
  configured: boolean;
  environment?: 'sandbox' | 'production';
  priority: number;
  capabilities: string[];
  hostedFields?: HostedFieldsConfig;
}

export interface ProcessorStatusResponse {
  priority: string[];
  processors: ProcessorStatusEntry[];
}

export interface ProcessorPayment {
  id: string;
  debtorId?: string;
  collectionAccountId?: string;
  debtId?: string;
  processor: string;
  type: 'sale' | 'refund' | 'void' | 'recurring_sale';
  status: 'approved' | 'declined' | 'voided' | 'refunded' | 'error' | 'pending';
  amountCents: number;
  currency: string;
  convenienceFeeCents: number;
  processorTxnId?: string;
  authCode?: string;
  responseText?: string;
  cardBrand?: string;
  cardLast4?: string;
  permitted: boolean;
  disclosureText?: string;
  disclosureAcknowledgedAt?: string;
  failureReason?: string;
  createdAt: string;
}

export interface ChargeProcessorPaymentPayload {
  collectionAccountId: string;
  debtorId?: string;
  debtId?: string;
  paymentPlanId?: string;
  amountCents: number;
  convenienceFeeCents?: number;
  paymentToken?: string;
  vaultId?: string;
  description?: string;
  processor?: string;
  disclosureAcknowledged: boolean;
  disclosureText?: string;
  idempotencyKey?: string;
}

export function getPaymentProcessorStatus() {
  return paymentsApi()<ProcessorStatusResponse>('/payment-processors/status', { method: 'GET' });
}
export function chargeProcessorPayment(payload: ChargeProcessorPaymentPayload) {
  return paymentsApi()<ProcessorPayment>('/payment-processors/charge', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
export function refundProcessorPayment(paymentId: string, amountCents?: number, reason?: string) {
  return paymentsApi()<ProcessorPayment>('/payment-processors/refund', {
    method: 'POST',
    body: JSON.stringify({ paymentId, amountCents, reason }),
  });
}
export function voidProcessorPayment(paymentId: string) {
  return paymentsApi()<ProcessorPayment>('/payment-processors/void', {
    method: 'POST',
    body: JSON.stringify({ paymentId }),
  });
}
export function getAccountProcessorPayments(collectionAccountId: string) {
  return paymentsApi()<ProcessorPayment[]>(
    `/payment-processors/accounts/${collectionAccountId}/payments`,
    { method: 'GET' },
  );
}
export function getDebtProcessorPayments(debtId: string) {
  return paymentsApi()<ProcessorPayment[]>(
    `/payment-processors/debts/${debtId}/payments`,
    { method: 'GET' },
  );
}

// ── Lead vendors (ping/post purchase + webhook/CSV import) — sales/admin ──
function leadVendorsApi() { return authenticatedApi(getToken() ?? ''); }

export interface LeadVendorStatus {
  name: string;
  displayName: string;
  configured: boolean;
  active: boolean;
  supportsPingPost: boolean;
  products: { id: string; name: string; price?: number; delivery?: string }[];
}

export interface LeadImportBatch {
  id: string;
  vendorName: string;
  source: 'webhook' | 'csv' | 'xlsx' | 'ping_post' | 'api_order';
  filename?: string;
  status: 'processing' | 'completed' | 'failed';
  totalRows: number;
  imported: number;
  duplicates: number;
  invalid: number;
  dncBlocked: number;
  totalCost?: number;
  rowErrors?: { row: number; reason: string }[];
  metadata?: {
    dedupe?: { row: number; matched: 'leads' | 'crm_leads'; matchedId: string }[];
    dnc?: { row: number; phone: string }[];
    skipTrace?: {
      provider: string;
      processed: number;
      found: number;
      manual: number;
      failed: number;
      estimatedCost: number;
      at: string;
    };
    campaign?: { campaignId: string | null; queued: number; skipped: number; at: string };
    [k: string]: unknown;
  };
  error?: string;
  createdAt: string;
}

export interface VendorLead {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  altPhones?: string[];
  streetAddress?: string;
  city?: string;
  needsSkipTrace?: boolean;
  state?: string;
  totalDebt?: number;
  debtTypes?: string[];
  qualityScore: number;
  qualityTier?: string;
  scoreFactors?: Record<string, unknown>;
  status: string;
  vendorName?: string;
  vendorLeadId?: string;
  importBatchId?: string;
  purchaseCost?: number;
  duplicateOf?: string;
  collectionAccountId?: string;
  tcpaConsent?: boolean;
  createdAt: string;
}

export interface VendorLeadList {
  leads: VendorLead[];
  total: number;
  page: number;
  limit: number;
}

export interface LeadPurchase {
  id: string;
  vendorName: string;
  criteria?: Record<string, any>;
  quantityRequested: number;
  quantityReceived: number;
  pricePerLead?: number;
  totalCost?: number;
  status: 'pending' | 'pinged' | 'posted' | 'completed' | 'rejected' | 'failed';
  importBatchId?: string;
  error?: string;
  createdAt: string;
}

export function getLeadVendorStatuses() {
  return leadVendorsApi()<LeadVendorStatus[]>('/lead-vendors', { method: 'GET' });
}
export function getLeadVendor(name: string) {
  return leadVendorsApi()<LeadVendorStatus>(`/lead-vendors/vendors/${encodeURIComponent(name)}`, { method: 'GET' });
}
export function priceVendorLead(vendor: string, criteria: Record<string, unknown>) {
  return leadVendorsApi()<{ accepted: boolean; price?: number; rejectionReason?: string }>('/lead-vendors/price', {
    method: 'POST',
    body: JSON.stringify({ vendor, ...criteria }),
  });
}
export function purchaseVendorLeads(payload: {
  vendor: string;
  quantity: number;
  states?: string[];
  debtTypes?: string[];
  minDebt?: number;
  maxDebt?: number;
  maxPricePerLead?: number;
}) {
  return leadVendorsApi()<{ purchase: LeadPurchase }>('/lead-vendors/purchase', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
export function getLeadPurchases(vendor?: string) {
  const qs = vendor ? `?vendor=${encodeURIComponent(vendor)}` : '';
  return leadVendorsApi()<LeadPurchase[]>(`/lead-vendors/purchases${qs}`, { method: 'GET' });
}
export function getLeadImportBatches(vendor?: string) {
  const qs = vendor ? `?vendor=${encodeURIComponent(vendor)}` : '';
  return leadVendorsApi()<LeadImportBatch[]>(`/lead-vendors/batches${qs}`, { method: 'GET' });
}
export function importVendorCsv(vendor: string, csv: string, filename?: string) {
  return leadVendorsApi()<{ batch: LeadImportBatch }>('/lead-vendors/import/csv', {
    method: 'POST',
    body: JSON.stringify({ vendor, csv, filename }),
  });
}
/**
 * Raw file upload — works for CSV (text/csv) and Excel (.xlsx workbooks
 * sent as binary; the API picks the parser by content-type/extension).
 */
export function importVendorFile(vendor: string, file: File) {
  const qs = `?vendor=${encodeURIComponent(vendor)}&filename=${encodeURIComponent(file.name)}`;
  return leadVendorsApi()<{ batch: LeadImportBatch }>(`/lead-vendors/import/csv${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
}
export interface BatchSkipTraceRun {
  batchId: string;
  provider: string;
  processed: number;
  found: number;
  manual: number;
  failed: number;
  skipped: { leadId: string; reason: string }[];
  estimatedCost: number;
  results: { leadId: string; resultId: string; status: string; phonesFound: number }[];
}
export function skipTraceImportBatch(batchId: string, maxLookups?: number) {
  return leadVendorsApi()<BatchSkipTraceRun>(`/lead-vendors/import/${batchId}/skip-trace`, {
    method: 'POST',
    body: JSON.stringify(maxLookups ? { maxLookups } : {}),
  });
}
export function getImportBatchSkipTraces(batchId: string) {
  return leadVendorsApi()<{ batchId: string; results: any[] }>(
    `/lead-vendors/import/${batchId}/skip-trace`,
    { method: 'GET' },
  );
}
export interface BatchCampaignResult {
  campaignId: string | null;
  queued: number;
  skipped: { leadId: string; reason: string }[];
}
export function startBatchCampaign(batchId: string, consentConfirmed: boolean) {
  return leadVendorsApi()<BatchCampaignResult>(`/lead-vendors/import/${batchId}/campaign`, {
    method: 'POST',
    body: JSON.stringify({ consentConfirmed }),
  });
}
export function getVendorLeads(filter: {
  vendor?: string;
  batchId?: string;
  minScore?: number;
  status?: string;
  disposition?: 'all' | 'imported' | 'duplicates';
  search?: string;
  page?: number;
  limit?: number;
}) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filter)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return leadVendorsApi()<VendorLeadList>(`/lead-vendors/leads${qs ? `?${qs}` : ''}`, { method: 'GET' });
}
export function assignVendorLeadToCollections(leadId: string) {
  return leadVendorsApi()<{ account: any; alreadyAssigned: boolean }>(
    `/lead-vendors/leads/${leadId}/assign-collections`,
    { method: 'POST' },
  );
}

// ── Collection AI (propensity / draft offers / next action / compliance) ──
// Mirrors settle-api /collection-ai/*. Every POST returns 503 with a clear
// body when the API has no AI key — the panel shows a setup hint instead.
function collectionAiApi() { return authenticatedApi(getToken() ?? ''); }

export interface CollectionAiStatus {
  configured: boolean;
  model: string;
  provider: string;
}

export interface CollectionAiPropensity {
  accountId: string;
  score: number; // 0-100
  reasoning: string;
  keyFactors: string[];
  heuristicScore: number;
  degraded: boolean;
  generatedAt: string;
}

export interface CollectionAiDraftOffer {
  accountId: string;
  offerAmount: number;
  targetPercent: number;
  termMonths: number;
  letter: string;
  complianceFlags: string[];
  requiresReview: true;
  generatedAt: string;
}

export interface CollectionAiNextAction {
  accountId: string;
  action: 'call' | 'email' | 'sms' | 'letter' | 'settle' | 'escalate';
  reason: string;
  scriptSnippet?: string;
  requiresReview: true;
  generatedAt: string;
}

export interface CollectionAiSummary {
  summary: string;
  keyPoints: string[];
  promisedActions: string[];
  sourceItemCount: number;
  generatedAt: string;
}

export interface CollectionAiComplianceFlag {
  rule: string;
  severity: 'high' | 'medium' | 'low';
  excerpt: string;
  guidance: string;
  source: 'deterministic' | 'llm';
}

export interface CollectionAiComplianceCheck {
  ok: boolean;
  flags: CollectionAiComplianceFlag[];
  suggestedRewrite?: string;
  requiresReview: true;
  generatedAt: string;
}

export function getCollectionAiStatus() {
  return collectionAiApi()<CollectionAiStatus>('/collection-ai/status', { method: 'GET' });
}
export function getCollectionAiPropensity(accountId: string) {
  return collectionAiApi()<CollectionAiPropensity>(`/collection-ai/propensity/${accountId}`, { method: 'POST' });
}
export function draftCollectionAiOffer(payload: {
  accountId: string;
  targetPercent?: number;
  termMonths?: number;
  notes?: string;
}) {
  return collectionAiApi()<CollectionAiDraftOffer>('/collection-ai/draft-offer', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
export function getCollectionAiNextAction(accountId: string) {
  return collectionAiApi()<CollectionAiNextAction>('/collection-ai/next-action', {
    method: 'POST',
    body: JSON.stringify({ accountId }),
  });
}
export function summarizeCollectionAi(payload: { accountId?: string; text?: string }) {
  return collectionAiApi()<CollectionAiSummary>('/collection-ai/summarize', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
export function checkCollectionAiCompliance(payload: {
  text: string;
  channel?: 'call_script' | 'sms' | 'email' | 'letter' | 'note';
}) {
  return collectionAiApi()<CollectionAiComplianceCheck>('/collection-ai/compliance-check', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ── E-signature (self-hosted capture + audit trail) ─────────────────────
// The browser calls settle-api directly, so the API sees the real client
// IP/UA — no Next.js proxy hop needed (unlike Prime's proxied version).
function esignApi() { return authenticatedApi(getToken() ?? ''); }

export interface EsignSignatureRecord {
  id: string;
  clientId?: string | null;
  documentId?: string | null;
  documentTitle: string;
  documentRef?: string | null;
  signerName: string;
  signatureMethod: 'drawn' | 'typed';
  documentSha256: string;
  signedPdfSha256: string;
  auditSha256: string;
  signedAt: string;
  createdAt: string;
}

export interface EsignSignPayload {
  documentTitle: string;
  documentId?: string;
  documentRef?: string;
  documentText?: string;
  signerName: string;
  signatureMethod: 'drawn' | 'typed';
  /** base64 / data-URL of the rendered signed PDF. */
  signedPdfBase64: string;
  clientId?: string;
  clientSignedAt?: string;
}

export function esignSign(payload: EsignSignPayload) {
  return esignApi()<{ success: boolean; signature: EsignSignatureRecord; downloadUrl: string | null }>(
    '/esign/sign',
    { method: 'POST', body: JSON.stringify(payload) },
  );
}

export function getEsignSignatures(filter?: { documentId?: string; clientId?: string }) {
  const params = new URLSearchParams();
  if (filter?.documentId) params.set('documentId', filter.documentId);
  if (filter?.clientId) params.set('clientId', filter.clientId);
  const qs = params.toString();
  return esignApi()<{ signatures: EsignSignatureRecord[] }>(`/esign/signatures${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

/**
 * Fetch a signed PDF and return a browser object URL. The JSON client can't
 * handle binary responses, so this does a direct authenticated fetch; the
 * caller is responsible for revoking the URL.
 */
export async function fetchSignedPdfObjectUrl(signatureId: string): Promise<string> {
  const token = getToken();
  const res = await fetch(`${API_URL}/esign/signatures/${encodeURIComponent(signatureId)}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.message || 'Could not download signed document');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// ── SI credits (shared si-gateway metering) ──────────────────────────────
// Mirrors settle-api /si-credits/* + /stripe/si-credits-checkout. Packs are
// one-time Stripe checkouts; the webhook grants credits at the gateway.
export interface SiCreditPack {
  id: string;
  name: string;
  priceUsd: number;
  credits: number;
}

export function getSiCreditPacks() {
  return api()<{ configured: boolean; packs: SiCreditPack[] }>('/si-credits/packs', { method: 'GET' });
}
export function getSiCreditsBalance() {
  return authenticatedApi(getToken() ?? '')<{ configured: boolean; balance: number }>(
    '/si-credits/balance',
    { method: 'GET' },
  );
}
export function createSiCreditsCheckout(packId: string) {
  return authenticatedApi(getToken() ?? '')<{ url: string; sessionId: string }>(
    '/stripe/si-credits-checkout',
    { method: 'POST', body: JSON.stringify({ packId }) },
  );
}

/** True when an API call failed with the gateway's credit-gate 402. */
export function isInsufficientCreditsError(err: unknown): boolean {
  const e = err as { status?: number; data?: { error?: string }; message?: string } | null;
  return (
    e?.status === 402 &&
    (e?.data?.error === 'insufficient_credits' ||
      /insufficient_credits/i.test(e?.message || '') ||
      /si credits/i.test(e?.message || ''))
  );
}

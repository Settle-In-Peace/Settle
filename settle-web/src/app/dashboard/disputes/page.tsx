'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { getAuthenticatedApi } from '../../../lib/api';
import DisputeProUpsell, { isUpgradeRequiredError } from '../../../components/DisputeProUpsell';
import ProGraceBanner from '../../../components/ProGraceBanner';
import ProMembershipPanel from '../../../components/ProMembershipPanel';
import { getStoredUser, isAuthenticated } from '../../../lib/authUtils';
import { SprintMailOrder, SprintMailOrderList } from './sprint-mail-ui';
import ConsumerAcknowledgment, { AcknowledgmentStatus, fetchAcknowledgmentStatus } from '../../../components/ConsumerAcknowledgment';
import { SmsAlertsUpsell } from './sms-alerts-upsell';
import { EmailVerificationPrompt } from '../../../components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequired } from '../../../lib/emailVerification';

type ItemStatus =
  | 'identified'
  | 'letter_ready'
  | 'mailed'
  | 'investigating'
  | 'resolved_deleted'
  | 'resolved_verified'
  | 'resolved_updated'
  | 'no_response';

type Strategy = 'factual_dispute' | 'goodwill' | 'pay_for_delete';

interface DisputeItem {
  id: string;
  furnisherName: string;
  accountLast4?: string;
  itemType: string;
  bureaus: string[];
  balance?: number | string;
  dateReported?: string;
  dateOpened?: string;
  lastPaymentDate?: string;
  status: ItemStatus;
  strategy: Strategy;
  reasonCodes: string[];
  siExplanation?: string;
  notes?: string;
  priorityScore?: number;
  priorityTier?: 'high' | 'medium' | 'low';
  priorityRationale?: string;
}

interface DisputeRound {
  id: string;
  roundNumber: number;
  status: 'draft' | 'sent' | 'completed';
  createdAt: string;
  sentAt?: string;
  responseDeadline?: string;
}

interface ReportTradeline {
  creditor?: string;
  accountType?: string;
  balance?: number | null;
  originalAmount?: number | null;
  status?: string | null;
  paymentStatus?: string | null;
  accountNumberMasked?: string | null;
  dateOpened?: string | null;
  lastPaymentDate?: string | null;
  monthlyPayment?: number | null;
}

interface ReportPersonalInfoVariant {
  value?: string;
  bureaus?: string[];
  current?: boolean | null;
  street?: string | null;
  unit?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}

interface ReportPersonalInfo {
  names?: ReportPersonalInfoVariant[];
  birthYear?: ReportPersonalInfoVariant[];
  birthDates?: ReportPersonalInfoVariant[];
  addresses?: ReportPersonalInfoVariant[];
  employers?: ReportPersonalInfoVariant[];
  ssnMasked?: string | null;
}

interface ReportImportRecord {
  id: string;
  bureau: string;
  createdAt: string;
  tradelines: ReportTradeline[];
  status?: 'parsed' | 'confirmed' | 'failed';
  confirmedAt?: string | null;
  sourceChars?: number;
  bureauData?: {
    personalInfo?: ReportPersonalInfo;
    creditorContacts?: { name?: string; address?: string | null; phone?: string | null }[];
  } | null;
}

/**
 * Normalize a printed DOB variant ("03/15/1975", "1975-03-15", "3-15-75")
 * into the MM/DD/YYYY the identity form uses. Returns null for ambiguous or
 * partial values — a wrong prefill is worse than none.
 */
function normalizeDobVariant(value?: string): string | null {
  if (!value) return null;
  const v = value.trim();
  let m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const [, mm, dd, yyyy] = m;
    const mo = parseInt(mm, 10);
    const dy = parseInt(dd, 10);
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return `${mm.padStart(2, '0')}/${dd.padStart(2, '0')}/${yyyy}`;
    }
    return null;
  }
  m = v.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (m) {
    const [, yyyy, mm, dd] = m;
    const mo = parseInt(mm, 10);
    const dy = parseInt(dd, 10);
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return `${mm.padStart(2, '0')}/${dd.padStart(2, '0')}/${yyyy}`;
    }
  }
  return null;
}

/**
 * Legacy one-line printed addresses ("531 E SANTA ANITA APT H BURBANK, CA
 * 91501") predate the structured extraction fields. Conservative parse: only
 * fire when the line starts with a house number and ends with ", ST ZIP";
 * the city is the trailing word-group before the comma. Multi-word cities
 * (RANCHO CUCAMONGA) can't be split reliably without a gazetteer, so when in
 * doubt we take fewer words — the user reviews the prefill anyway.
 */
const STREET_TYPE_PREFIX = /^(ST|AVE|AV|RD|DR|LN|LANE|BLVD|CT|WAY|PL|CIR|TER|TRL|PKWY|HWY|SQ|LOOP)\b/;

function parseReportAddressLine(line: string): { line1: string; line2: string; city: string; state: string; zip: string } | null {
  // Bureau data is ALL CAPS, so street-vs-city has no capitalization cue.
  // Prefer the lazy (longest-city) reading — multi-word cities like "Rancho
  // Cucamonga" are common — unless the street ends up a bare number or the
  // "city" starts with a street-type suffix, both signs the greedy
  // (longest-street) reading is the real one.
  const lazy = line.trim().match(/^(\d[\w\s.]*?)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?),\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/);
  const lazyBad = !lazy || !/\s/.test(lazy[1].trim()) || STREET_TYPE_PREFIX.test(lazy[2].toUpperCase());
  const m = lazyBad
    ? line.trim().match(/^(\d[\w\s.]*)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?),\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/)
    : lazy;
  if (!m) return null;
  let street = m[1].trim();
  let city = m[2].trim();
  // If the street still looks like it absorbed city words (e.g. "9557
  // DEERBROOK RANCHO" with city "CUCAMONGA"), prefer the single-word city
  // reading only when the alternative leaves a plausible numbered street.
  const unitMatch = street.match(/^(.*?)\s+(?:APT|APARTMENT|UNIT|STE|SUITE|#)\s*(\w+)$/i);
  const line2 = unitMatch ? `APT ${unitMatch[2].toUpperCase()}` : '';
  const line1 = unitMatch ? unitMatch[1].trim() : street;
  if (!/\s/.test(line1)) return null; // a bare number is not a street
  return {
    line1: line1.toLowerCase().replace(/(^|\s)\w/g, (c) => c.toUpperCase()),
    line2,
    city: city.toLowerCase().replace(/(^|\s)\w/g, (c) => c.toUpperCase()),
    state: m[3],
    zip: m[4],
  };
}

/** Pick the prefill address: current variant first, then the first variant. */
function pickReportAddress(pi: ReportPersonalInfo): ReportPersonalInfoVariant | null {
  const list = pi.addresses || [];
  return list.find((a) => a.current) || list[0] || null;
}

const NEGATIVE_PATTERN = /collection|charge.?off|late|delinquen|derog|default|repossess|foreclos|bankrupt|settled|write.?off/i;

function isNegativeTradeline(t: ReportTradeline): boolean {
  return NEGATIVE_PATTERN.test(
    `${t.status ?? ''} ${t.paymentStatus ?? ''} ${t.accountType ?? ''}`,
  );
}

/**
 * Tri-merge PDFs print the same account once per bureau section and older
 * imports stored them as separate tradelines (the analyzer now dedupes at
 * analysis time, but the inventory display reads raw stored tradelines).
 * Same creditor + same last-4 = the same account, mirrored across bureaus.
 * Rows without a last-4 fall back to creditor+type+balance, matching the
 * backend analysis key.
 */
function dedupeTradelines(tls: ReportTradeline[]): ReportTradeline[] {
  const seen = new Set<string>();
  const out: ReportTradeline[] = [];
  for (const t of tls) {
    const creditor = (t.creditor ?? '').trim().toLowerCase();
    const last4 = (t.accountNumberMasked ?? '').replace(/\D/g, '').slice(-4);
    const key = last4
      ? `${creditor}|${last4}`
      : `${creditor}|${(t.accountType ?? '').toLowerCase()}|${t.balance ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

interface CreditMonitoringGateStatus {
  enrolled?: boolean;
  enrollment?: {
    status?: 'pending' | 'active' | 'paused' | 'cancelled' | 'unenrolled';
  } | null;
}

interface DisputeSummary {
  aggregateDeletedItems?: number;
}

interface IdentityForm {
  fullName: string;
  suffix: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  zip: string;
  /** Composed "City, ST ZIP" — what the letters and API consume. Persisted
   *  for backward compatibility with saves that predate the split fields. */
  cityStateZip: string;
  dateOfBirth: string;
  ssnLast4: string;
}

const STATUS_COLUMNS: { key: string; title: string; statuses: ItemStatus[]; hint: string; dot: string; ring: string }[] = [
  { key: 'identified', title: 'Identified', statuses: ['identified'], hint: 'Click the items you want to dispute', dot: 'bg-blue-500', ring: 'border-t-blue-500' },
  { key: 'letter_ready', title: 'Letter ready', statuses: ['letter_ready'], hint: 'Print, review, sign', dot: 'bg-violet-500', ring: 'border-t-violet-500' },
  { key: 'mailed', title: 'Mailed', statuses: ['mailed'], hint: 'Keep receipts', dot: 'bg-amber-500', ring: 'border-t-amber-500' },
  { key: 'investigating', title: 'Investigating', statuses: ['investigating'], hint: 'Track the response clock', dot: 'bg-orange-500', ring: 'border-t-orange-500' },
  { key: 'resolved', title: 'Resolved', statuses: ['resolved_deleted', 'resolved_verified', 'resolved_updated', 'no_response'], hint: 'Record what happened', dot: 'bg-emerald-500', ring: 'border-t-emerald-500' },
];

const GOAL_OPTIONS: { value: string; label: string; hint: string }[] = [
  { value: 'home_purchase', label: 'Buy a home', hint: 'mortgage readiness' },
  { value: 'home_refi', label: 'Refinance my home', hint: 'better rate' },
  { value: 'auto', label: 'Buy or refinance a car', hint: 'auto lending' },
  { value: 'business_funding', label: 'Business funding', hint: 'capital access' },
  { value: 'lower_rates', label: 'Lower my interest rates', hint: 'cheaper credit' },
  { value: 'rent', label: 'Rent an apartment', hint: 'screening approval' },
  { value: 'rebuild', label: 'Just rebuild my credit', hint: 'general health' },
  { value: 'other', label: 'Something else', hint: '' },
];

const GOAL_TIMELINES: { value: string; label: string }[] = [
  { value: 'asap', label: 'As soon as possible' },
  { value: '3-6', label: 'Within 3-6 months' },
  { value: '6-12', label: 'Within 6-12 months' },
  { value: 'improving', label: 'No deadline — just improving' },
];

/** Must match the API's logged consent language verbatim — the consent record
 *  proves what was on screen. */
const PARTNER_CONSENT_LANGUAGE =
  'Optional — I agree Settle In Peace and its partners may contact me about offers related to my goals by phone, text, and email. Consent is not a condition of using the service.';

interface UserGoal {
  goal: string;
  timeline?: string;
  state?: string;
  partnerContactConsent: boolean;
}

const TIER_STYLES: Record<string, { badge: string; label: string }> = {
  high: { badge: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300', label: 'High priority' },
  medium: { badge: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300', label: 'Medium priority' },
  low: { badge: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300', label: 'Lower priority' },
};

function typeChipClasses(itemType: string): string {
  switch (itemType) {
    case 'collection': return 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300';
    case 'chargeoff': return 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300';
    case 'late_payment': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300';
    case 'medical': return 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300';
    case 'inquiry': return 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300';
    case 'public_record': return 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300';
    case 'personal_info': return 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300';
    default: return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300';
  }
}

function statusPillClasses(status: string): string {
  switch (status) {
    case 'identified': return 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300';
    case 'letter_ready': return 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300';
    case 'mailed': return 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300';
    case 'investigating': return 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300';
    case 'resolved_deleted': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300';
    case 'resolved_verified': return 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300';
    case 'resolved_updated': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300';
    default: return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300';
  }
}

const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME',
  'MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI',
  'SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','PR','GU','VI','AS','MP',
];

const emptyIdentity: IdentityForm = {
  fullName: '',
  suffix: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  zip: '',
  cityStateZip: '',
  dateOfBirth: '',
  ssnLast4: '',
};

function money(value?: number | string | null) {
  const num = Number(value);
  if (value == null || Number.isNaN(num)) return 'Not listed';
  return `$${num.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function dateLabel(value?: string) {
  if (!value) return 'Not listed';
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function strategyLabel(strategy: Strategy) {
  if (strategy === 'goodwill') return 'Goodwill request';
  if (strategy === 'pay_for_delete') return 'Written settlement + deletion proposal';
  return 'Factual accuracy dispute';
}

function statusLabel(status: ItemStatus) {
  return status.replace(/_/g, ' ');
}

export default function DisputesDashboardPage() {
  const router = useRouter();
  const [items, setItems] = useState<DisputeItem[]>([]);
  const [rounds, setRounds] = useState<DisputeRound[]>([]);
  const [sprintOrders, setSprintOrders] = useState<SprintMailOrder[]>([]);
  const [imports, setImports] = useState<ReportImportRecord[]>([]);
  const [summary, setSummary] = useState<DisputeSummary | null>(null);
  const [hasReportAccess, setHasReportAccess] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string>('');
  const [proSuccess, setProSuccess] = useState(false);
  const [proActivating, setProActivating] = useState(false);
  const [suggestions, setSuggestions] = useState<{ id: string; priority: number; category: string; title: string; body: string; actionLabel?: string; actionHref?: string; evidence?: string }[]>([]);
  const [notice, setNotice] = useState('');
  const [selectedImport, setSelectedImport] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [identityWarning, setIdentityWarning] = useState(false);
  const [userGoal, setUserGoal] = useState<UserGoal | null>(null);
  const [goalDraft, setGoalDraft] = useState({ goal: '', timeline: '', state: '', partnerContactConsent: false });
  const [goalEditing, setGoalEditing] = useState(false);
  const [goalDismissed, setGoalDismissed] = useState(() => typeof window !== 'undefined' && localStorage.getItem('si_goal_dismissed') === '1');
  const [showAllPositive, setShowAllPositive] = useState(false);
  const autoAnalyzedRef = useRef(false);
  const [identity, setIdentity] = useState<IdentityForm>(emptyIdentity);
  const [manual, setManual] = useState({
    furnisherName: '',
    accountLast4: '',
    itemType: 'collection',
    bureaus: ['equifax', 'experian', 'transunion'],
    balance: '',
    dateReported: '',
    notes: '',
    intentToPay: false,
    userAssertion: '',
  });
  const [outcomeDrafts, setOutcomeDrafts] = useState<Record<string, string>>({});
  const [ackStatus, setAckStatus] = useState<AcknowledgmentStatus | null>(null);
  const [monitoringEnrolled, setMonitoringEnrolled] = useState<boolean | null>(null);
  const [monitoringPromoDismissed, setMonitoringPromoDismissed] = useState(true);
  const [showAckGate, setShowAckGate] = useState(false);

  const load = async () => {
    const api = getAuthenticatedApi();
    const [itemRows, roundRows, importRows, summaryRow, monitoringStatus, sprintOrderRows] = await Promise.all([
      api<DisputeItem[]>('/disputes/items', { method: 'GET' }),
      api<DisputeRound[]>('/disputes/rounds', { method: 'GET' }),
      api<ReportImportRecord[]>('/report-import', { method: 'GET' }).catch(() => null),
      api<DisputeSummary>('/disputes/summary', { method: 'GET' }).catch(() => null),
      api<CreditMonitoringGateStatus>('/credit-monitoring/status', { method: 'GET' }).catch(() => null),
      api<SprintMailOrder[]>('/sprint-mail/orders', { method: 'GET' }).catch(() => []),
    ]);
    api<{ suggestions: { id: string; priority: number; category: string; title: string; body: string; actionLabel?: string; actionHref?: string; evidence?: string }[] }>('/suggestions', { method: 'GET' }).then((res) => {
      if (Array.isArray(res?.suggestions)) setSuggestions(res.suggestions);
    }).catch(() => {});
    fetchAcknowledgmentStatus().then((ack: AcknowledgmentStatus | null) => {
      if (ack?.signed) setAckStatus(ack);
    });
    // Profile is the durable home for identity data once saved — DOB persists
    // there from the first packet generation. Fill only an empty field: what
    // the user typed this session (localStorage) always wins.
    api<{ dateOfBirth?: string }>('/auth/profile', { method: 'GET' }).then((profile) => {
      if (!profile?.dateOfBirth) return;
      const iso = String(profile.dateOfBirth).slice(0, 10);
      const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return;
      const mmddyyyy = `${m[2]}/${m[3]}/${m[1]}`;
      setIdentity((cur) => (cur.dateOfBirth ? cur : { ...cur, dateOfBirth: mmddyyyy }));
    }).catch(() => {});
    setItems(Array.isArray(itemRows) ? itemRows : []);
    setRounds(Array.isArray(roundRows) ? roundRows : []);
    setImports(Array.isArray(importRows) ? importRows : []);

    // Identity prefill — registration supplies the name (done at mount); the
    // credit report itself supplies what registration never collects: the
    // on-file mailing address bureaus match disputes by, the masked-SSN last
    // four, and often a printed date of birth. Only empty fields are filled —
    // anything the user typed (or that persisted in localStorage) wins.
    const identityImport = (Array.isArray(importRows) ? importRows : []).find(
      (record) => record.bureauData?.personalInfo,
    );
    const pi = identityImport?.bureauData?.personalInfo;
    if (pi) {
      setIdentity((cur) => {
        const next = { ...cur };
        if (!next.ssnLast4 && pi.ssnMasked) {
          const digits = pi.ssnMasked.replace(/\D/g, '');
          if (digits.length >= 4) next.ssnLast4 = digits.slice(-4);
        }
        if (!next.dateOfBirth) {
          for (const variant of pi.birthDates || []) {
            const dob = normalizeDobVariant(variant.value);
            if (dob) { next.dateOfBirth = dob; break; }
          }
        }
        if (!next.addressLine1 || !next.city || !next.state || !next.zip) {
          const variant = pickReportAddress(pi);
          if (variant) {
            if (variant.street && variant.city && variant.state && variant.zip) {
              const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\w/g, (c) => c.toUpperCase());
              if (!next.addressLine1) {
                next.addressLine1 = titleCase(variant.street);
                if (variant.unit && !next.addressLine2) next.addressLine2 = variant.unit;
              }
              if (!next.city) next.city = titleCase(variant.city);
              if (!next.state) next.state = variant.state;
              if (!next.zip) next.zip = variant.zip;
            } else if (variant.value) {
              const parsed = parseReportAddressLine(variant.value);
              if (parsed) {
                if (!next.addressLine1) {
                  next.addressLine1 = parsed.line1;
                  if (parsed.line2 && !next.addressLine2) next.addressLine2 = parsed.line2;
                }
                if (!next.city) next.city = parsed.city;
                if (!next.state) next.state = parsed.state;
                if (!next.zip) next.zip = parsed.zip;
              }
            }
          }
        }
        return next;
      });
    }
    setSprintOrders(Array.isArray(sprintOrderRows) ? sprintOrderRows : []);
    setSummary(summaryRow);

    const completedImport = Boolean(
      importRows?.some((record) => record.status === 'confirmed' || Boolean(record.confirmedAt)),
    );
    const monitoringEnrollment = Boolean(
      monitoringStatus?.enrolled &&
        ['active', 'pending'].includes(monitoringStatus.enrollment?.status ?? ''),
    );
    // If either lightweight access check fails, fail open rather than locking
    // someone out because of a transient API error — this is a UX gate, not a
    // security boundary.
    setMonitoringEnrolled(monitoringEnrollment);
    // Workspace access: a confirmed import OR monitoring enrollment OR any
    // existing dispute items. The items clause matters because the product
    // itself offers manual item entry as the no-import path — without it,
    // users who added items manually (or whose analysis ran off a parsed
    // report) were locked behind the first-step gate with data in the system.
    const hasItems = Array.isArray(itemRows) && itemRows.length > 0;
    if (completedImport || monitoringEnrollment || hasItems) {
      setHasReportAccess(true);
    } else if (importRows !== null && monitoringStatus !== null) {
      setHasReportAccess(false);
    }
  };

  // Preselection handoff from the tri-bureau report — clicking "Dispute this"
  // or "Prepare letters" there drops item ids here so the user lands with the
  // right rows already selected for the packet.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('sip-preselect');
      if (!raw) return;
      const ids = JSON.parse(raw);
      if (Array.isArray(ids) && ids.length) {
        setSelectedIds((prev) => new Set([...prev, ...ids.filter((x): x is string => typeof x === 'string')]));
        setNotice(`${ids.length} item${ids.length > 1 ? 's' : ''} selected from your report — fill in the identity block and generate the packet when ready.`);
      }
      sessionStorage.removeItem('sip-preselect');
    } catch { /* ignore malformed handoff */ }
  }, []);

  // Stripe return + paywall actionUrl landing. Two query shapes:
  //   ?dispute_pro=success — user just paid; confirm activation visibly and
  //     poll status (the webhook usually lands in seconds, but a slow or
  //     retried delivery must never leave a paying customer staring at a
  //     non-entitled page wondering if the charge worked).
  //   ?upgrade=pro — paywall payload actionUrl; surface the upsell directly
  //     instead of dropping the user on a page with no upgrade in view.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('dispute_pro') === 'success') {
      setProSuccess(true);
      setProActivating(true);
      let attempts = 0;
      const poll = async () => {
        attempts += 1;
        try {
          const api = getAuthenticatedApi();
          const st = await api<{ entitled?: boolean }>('/dispute-pro/status', { method: 'GET' });
          if (st?.entitled) {
            setProActivating(false);
            window.history.replaceState({}, '', '/dashboard/disputes');
            return;
          }
        } catch { /* transient — keep polling */ }
        if (attempts < 10) setTimeout(poll, 3000);
        else setProActivating(false); // webhook badly delayed — banner still confirms the payment itself
      };
      poll();
    } else if (params.get('upgrade') === 'pro') {
      setUpgradeReason('Credit-powered tools — report imports, progress tracking, escalation letters — are part of Settle Pro. Two ways in below.');
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push('/login');
      return;
    }
    setMonitoringPromoDismissed(localStorage.getItem('si_monitoring_promo_dismissed') === '1');
    const stored = getStoredUser();
    const savedIdentity = typeof window !== 'undefined' ? localStorage.getItem('si_dispute_identity') : null;
    let parsed: Partial<IdentityForm> = {};
    try {
      parsed = savedIdentity ? JSON.parse(savedIdentity) : {};
    } catch {
      parsed = {};
    }
    // Migrate saves that predate the split fields: parse "City, ST ZIP"
    // into parts so the user never retypes anything.
    if (parsed.cityStateZip && !parsed.city && !parsed.state && !parsed.zip) {
      const m = parsed.cityStateZip.match(/^(.+?),\s*([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)$/);
      if (m) {
        parsed = { ...parsed, city: m[1].trim(), state: m[2].toUpperCase(), zip: m[3] };
      }
    }
    setIdentity({
      ...emptyIdentity,
      ...parsed,
      fullName: parsed.fullName || [stored?.firstName, stored?.lastName].filter(Boolean).join(' ') || '',
    });
    load()
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load dispute data'))
      .finally(() => setLoading(false))
      .then(() => {
        // Auto-scan handoff from the report-import confirm screen: /dashboard/disputes?import=<id>
        // runs the SI analyzer immediately so the user lands on results, not another button.
        if (autoAnalyzedRef.current) return;
        const importId = new URLSearchParams(window.location.search).get('import');
        if (!importId) return;
        autoAnalyzedRef.current = true;
        setSelectedImport(importId);
        run('analyze', async () => {
          const api = getAuthenticatedApi();
          // The matrix/score enrichment passes run in the background after
          // import — analyzing before they finish means cross-bureau mismatch
          // escalation never sees the data. Poll briefly for the _meta stamp
          // the passes write when done (graceful cap: analyze anyway).
          const metaReady = async (): Promise<boolean> => {
            try {
              const rec = await api<{ bureauData?: { _meta?: unknown } }>(`/report-import/${importId}`, { method: 'GET' });
              return Boolean(rec?.bureauData?._meta);
            } catch { return false; }
          };
          const deadline = Date.now() + 90_000;
          while (Date.now() < deadline) {
            if (await metaReady()) break;
            await new Promise((r) => setTimeout(r, 4000));
          }
          const result = await api<{ count: number }>('/disputes/analyze', {
            method: 'POST',
            body: JSON.stringify({ importId }),
            timeout: 180_000,
          } as never);
          setNotice(`Analysis complete — ${result.count} disputable item${result.count === 1 ? '' : 's'} in your inventory.`);
        });
      });
  }, [router]);

  const grouped = useMemo(() => {
    const map = new Map<string, DisputeItem[]>();
    for (const col of STATUS_COLUMNS) map.set(col.key, []);
    for (const item of items) {
      const col = STATUS_COLUMNS.find((candidate) => candidate.statuses.includes(item.status)) || STATUS_COLUMNS[0];
      map.get(col.key)?.push(item);
    }
    // SI priority ranking inside every column — strongest candidates first.
    for (const list of map.values()) {
      list.sort((a, b) => (b.priorityScore ?? -1) - (a.priorityScore ?? -1));
    }
    return map;
  }, [items]);

  const latestImport = useMemo(() => {
    const confirmed = imports
      .filter((r) => r.status === 'confirmed' || Boolean(r.confirmedAt) || (r.tradelines?.length ?? 0) > 0)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return confirmed[0] ?? null;
  }, [imports]);

  const pipelineStep = useMemo(() => {
    if (!latestImport) return 1;
    if (items.length === 0) return 2;
    if (rounds.length === 0) return 3;
    const anyMailed = items.some((i) => ['mailed', 'investigating', 'resolved_deleted', 'resolved_verified', 'resolved_updated', 'no_response'].includes(i.status));
    if (!anyMailed) return 4;
    const anyActive = items.some((i) => ['mailed', 'investigating'].includes(i.status));
    if (anyActive) return 5;
    return 6;
  }, [latestImport, items, rounds]);

  const unresolved = useMemo(
    () => items.filter((item) => ['identified', 'letter_ready', 'resolved_verified', 'resolved_updated', 'no_response'].includes(item.status)),
    [items],
  );

  // Rank across the whole unresolved inventory — #1 is SI's strongest
  // candidate regardless of which column the card sits in.
  const rankById = useMemo(() => {
    const sorted = [...unresolved].sort((a, b) => (b.priorityScore ?? -1) - (a.priorityScore ?? -1));
    const map = new Map<string, number>();
    sorted.forEach((item, index) => map.set(item.id, index + 1));
    return map;
  }, [unresolved]);

  // Drop selections for items that are no longer unresolved (deleted/removed).
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = new Set(unresolved.map((item) => item.id));
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [unresolved]);

  useEffect(() => {
    if (!isAuthenticated()) return;
    const api = getAuthenticatedApi();
    api<UserGoal | null>('/goals', { method: 'GET' })
      .then((row) => {
        if (row && row.goal) {
          setUserGoal(row);
          setGoalDraft({ goal: row.goal, timeline: row.timeline || '', state: row.state || '', partnerContactConsent: row.partnerContactConsent });
        }
      })
      .catch(() => undefined);
  }, []);

  const saveGoal = async () => {
    if (!goalDraft.goal) return;
    await run('goal', async () => {
      const api = getAuthenticatedApi();
      const saved = await api<UserGoal>('/goals', { method: 'PUT', body: JSON.stringify(goalDraft) });
      setUserGoal(saved);
      setGoalEditing(false);
      setNotice('Goal saved — SI will tailor guidance to it.');
    });
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectTopPicks = () => {
    const top = [...unresolved]
      .sort((a, b) => (b.priorityScore ?? -1) - (a.priorityScore ?? -1))
      .slice(0, 3)
      .map((item) => item.id);
    setSelectedIds(new Set(top));
  };
  const deletedCount = items.filter((item) => item.status === 'resolved_deleted').length;
  const activeDeadlines = rounds.filter((round) => round.responseDeadline && round.status === 'sent');
  const sprintOrderForRound = (roundId: string) => sprintOrders.find((order) => order.roundId === roundId && !['draft', 'failed'].includes(order.status));

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError('');
    setNotice('');
    setVerificationRequired(false);
    try {
      await fn();
      await load();
    } catch (err) {
      if (isEmailVerificationRequired(err)) {
        announceEmailVerificationRequired();
        setVerificationRequired(true);
      } else {
        setError(err instanceof Error ? err.message : 'Action failed');
      }
    } finally {
      setBusy('');
    }
  };

  const submitManual = async (event: FormEvent) => {
    event.preventDefault();
    await run('add-item', async () => {
      const api = getAuthenticatedApi();
      await api('/disputes/items', {
        method: 'POST',
        body: JSON.stringify({
          furnisherName: manual.furnisherName,
          accountLast4: manual.accountLast4 || undefined,
          itemType: manual.itemType,
          bureaus: manual.bureaus,
          balance: manual.balance ? Number(manual.balance) : undefined,
          dateReported: manual.dateReported || undefined,
          notes: manual.notes || undefined,
          intentToPay: manual.intentToPay,
          userAssertion: manual.userAssertion || undefined,
        }),
      });
      setManual({ ...manual, furnisherName: '', accountLast4: '', balance: '', dateReported: '', notes: '', userAssertion: '' });
      setNotice('Item added and analyzed.');
    });
  };

  const analyzeImport = async () => {
    if (!selectedImport) {
      setError('Choose an imported report first.');
      return;
    }
    await run('analyze', async () => {
      const api = getAuthenticatedApi();
      const result = await api<{ count: number }>('/disputes/analyze', {
        method: 'POST',
        body: JSON.stringify({ importId: selectedImport }),
        timeout: 180_000,
      } as never);
      setNotice(`Analysis complete — ${result.count} disputable item${result.count === 1 ? '' : 's'} in your inventory.`);
    });
  };

  /** Auto-format DOB as MM/DD/YYYY while typing — digits only, slashes inserted. */
  const formatDob = (raw: string): string => {
    const d = raw.replace(/\D/g, '').slice(0, 8);
    if (d.length <= 2) return d;
    if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
    return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
  };

  /** Valid calendar date in MM/DD/YYYY, plausible birth year. */
  const dobValid = (v: string): boolean => {
    const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return false;
    const mo = parseInt(m[1], 10);
    const dy = parseInt(m[2], 10);
    const yr = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || dy < 1 || dy > 31) return false;
    const now = new Date().getFullYear();
    if (yr < now - 110 || yr > now - 18) return false;
    const dt = new Date(yr, mo - 1, dy);
    return dt.getMonth() === mo - 1 && dt.getDate() === dy;
  };

  const composedCityStateZip = [identity.city.trim(), identity.state.trim(), identity.zip.trim()].every(Boolean)
    ? `${identity.city.trim()}, ${identity.state.trim().toUpperCase()} ${identity.zip.trim()}`
    : '';
  const zipValid = /^\d{5}(-\d{4})?$/.test(identity.zip.trim());

  const generatePacket = async (skipIdentityWarning = false) => {
    if (!identity.fullName || !identity.addressLine1 || !identity.city.trim() || !identity.state.trim() || !zipValid) {
      setError('Add your name and full mailing address — street, city, state, and a 5-digit ZIP — before generating letters. They are used only to draft the letters you review.');
      return;
    }
    // Bureaus match mailed disputes to files largely on DOB + SSN. Letters
    // without them are routinely discarded as unverifiable — collect before
    // anything goes out, while still respecting the user's choice to
    // handwriting-sensitive data onto paper instead of storing it.
    if (!skipIdentityWarning && (!identity.dateOfBirth.trim() || !dobValid(identity.dateOfBirth) || identity.ssnLast4.trim().length !== 4)) {
      setIdentityWarning(true);
      return;
    }
    setIdentityWarning(false);
    // No-lawsuit gate: the acknowledgment screen must appear before the
    // FIRST packet generation. The server also hard-blocks generation
    // without it, so this precheck is a UX nicety, not the boundary.
    const ack = ackStatus ?? (await fetchAcknowledgmentStatus());
    if (ack) setAckStatus(ack);
    // Fail open when the status fetch itself fails (transient API error):
    // the server is the real boundary and returns acknowledgment_required,
    // which re-opens the gate below. Only a definitive unsigned status
    // opens the gate here.
    if (ack && !ack.signed) {
      setShowAckGate(true);
      return;
    }
    await run('generate', async () => {
      localStorage.setItem('si_dispute_identity', JSON.stringify({ ...identity, cityStateZip: composedCityStateZip }));
      const api = getAuthenticatedApi();
      // Persist DOB to the profile so it follows the account across devices —
      // bureaus need it on every letter, and the user should type it exactly once.
      if (identity.dateOfBirth.trim() && dobValid(identity.dateOfBirth)) {
        api('/auth/profile', { method: 'PUT', body: JSON.stringify({ dateOfBirth: identity.dateOfBirth.trim() }) }).catch(() => {});
      }
      // Duplicate-round guard: each click creates a NEW round, and piling up
      // unmailed drafts is pure confusion. If one is still open, offer to
      // continue reviewing it instead of minting another.
      const openDraft = rounds.find((r) => r.status === 'draft');
      if (openDraft) {
        const openExisting = window.confirm(
          `Round ${openDraft.roundNumber} is still an unmailed draft packet.\n\nOK — open that packet and review/print it now\nCancel — create a brand-new round anyway`,
        );
        if (openExisting) {
          router.push(`/dashboard/disputes/print/${openDraft.id}`);
          return;
        }
      }
      let round: DisputeRound;
      try {
        round = await api<DisputeRound>('/disputes/rounds', { method: 'POST', body: JSON.stringify({}) });
      } catch (err) {
        if (isUpgradeRequiredError(err)) {
          setUpgradeReason('Round 2 escalation letters are part of Settle Pro. Your round 1 letters stay free — print and mail them first, then upgrade when the bureau responds.');
          return;
        }
        throw err;
      }
      setUpgradeReason('');
      try {
        const result = await api<{ letters: unknown[] }>(`/disputes/rounds/${round.id}/generate`, {
          method: 'POST',
          body: JSON.stringify({ consumer: { ...identity, cityStateZip: composedCityStateZip }, itemIds: unresolved.filter((item) => selectedIds.has(item.id)).map((item) => item.id) }),
        });
        // Seamless continuation: the letters ARE the payoff — take the user
        // straight to the review/print page instead of a banner they may
        // never see mid-page.
        router.push(`/dashboard/disputes/print/${round.id}?drafted=1`);
      } catch (err) {
        if (err instanceof Error && err.message.includes('acknowledgment_required')) {
          // Server-side enforcement caught a stale/unsigned state — open
          // the gate instead of surfacing a dead error.
          setAckStatus(null);
          setShowAckGate(true);
          return;
        }
        throw err;
      }
    });
  };

  const handleAckSigned = () => {
    setShowAckGate(false);
    // Mark signed locally when we have a prior status object; otherwise the
    // status refetch inside generatePacket picks up the fresh signature.
    setAckStatus((prev) => (prev ? { ...prev, signed: true } : prev));
    // Seamless continuation: the user clicked generate, signed, and the
    // generation they asked for now proceeds without a second click.
    void generatePacket();
  };

  const markSent = async (round: DisputeRound) => {
    await run(`sent-${round.id}`, async () => {
      const api = getAuthenticatedApi();
      await api(`/disputes/rounds/${round.id}/mark-sent`, { method: 'POST', body: JSON.stringify({}) });
      setNotice(`Round ${round.roundNumber} marked mailed. The response deadline clock is now tracked.`);
    });
  };

  const deleteRound = async (round: DisputeRound) => {
    if (!window.confirm(`Remove draft round ${round.roundNumber}? Its letters are discarded and can be regenerated — rounds already marked mailed always stay on your record.`)) return;
    await run(`del-${round.id}`, async () => {
      const api = getAuthenticatedApi();
      await api(`/disputes/rounds/${round.id}`, { method: 'DELETE' });
      setRounds((prev) => prev.filter((r) => r.id !== round.id));
      setNotice(`Draft round ${round.roundNumber} removed.`);
    });
  };

  const saveOutcome = async (item: DisputeItem) => {
    const outcome = outcomeDrafts[item.id];
    if (!outcome) return;
    await run(`outcome-${item.id}`, async () => {
      const api = getAuthenticatedApi();
      await api(`/disputes/items/${item.id}/outcome`, {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      });
      setNotice('Outcome recorded.');
    });
  };

  const updateStrategy = async (item: DisputeItem, strategy: Strategy) => {
    await run(`strategy-${item.id}`, async () => {
      const api = getAuthenticatedApi();
      await api(`/disputes/items/${item.id}`, { method: 'PATCH', body: JSON.stringify({ strategy }) });
    });
  };

  // Purpose-of-dispute picker: the consumer's factual assertion feeds analysis
  // (reason codes + strategy recompute server-side) and lands in the letter as
  // a first-person statement. Empty string clears the assertion.
  const updateAssertion = async (item: DisputeItem, userAssertion: string) => {
    await run(`assertion-${item.id}`, async () => {
      const api = getAuthenticatedApi();
      const updated = await api<DisputeItem>(`/disputes/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ userAssertion: userAssertion || null }),
      });
      setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, ...updated } : row)));
      setNotice(userAssertion
        ? `${item.furnisherName}: your assertion is now part of the analysis — newly generated letters will state it in your name. Review every word before mailing.`
        : `${item.furnisherName}: assertion cleared — letters will ask the bureau to verify everything.`);
    });
  };

  const ASSERTION_OPTIONS: { value: string; label: string }[] = [
    { value: '', label: 'No specific error — make them verify everything' },
    { value: 'never_mine', label: 'This account is not mine' },
    { value: 'not_authorized', label: 'I did not authorize this' },
    { value: 'incorrect_balance', label: 'The balance is wrong' },
    { value: 'incorrect_dates', label: 'The dates are wrong' },
    { value: 'not_late', label: 'I was never late on this' },
  ];

  const assertionPicker = (item: DisputeItem, compact = false) => (
    <select
      key={`assertion-${item.id}`}
      defaultValue=""
      onChange={(e) => updateAssertion(item, e.target.value)}
      disabled={busy === `assertion-${item.id}`}
      className={`rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-white ${compact ? 'max-w-[180px]' : 'mt-1 w-full'}`}
      aria-label={`What is wrong with the ${item.furnisherName} item`}
    >
      {ASSERTION_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );

  const deleteItem = async (item: DisputeItem) => {
    if (!window.confirm(`Remove ${item.furnisherName} from the dispute inventory? Generated letters for this item will also be removed.`)) return;
    await run(`delete-${item.id}`, async () => {
      const api = getAuthenticatedApi();
      await api(`/disputes/items/${item.id}`, { method: 'DELETE' });
      setNotice('Item removed.');
    });
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-zinc-600 dark:bg-black dark:text-zinc-400">Loading dispute workspace...</div>;
  }

  if (hasReportAccess === false) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-black">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm dark:border-blue-900 dark:bg-zinc-950 sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">First step</p>
            <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight text-black dark:text-white sm:text-4xl">
              Your dispute engine starts with your credit report
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400 sm:text-base">
              SI analyzes the actual accounts, balances, dates, and furnishers on your credit report to identify items you may choose to review or dispute. Before this workspace opens, choose how you want your report brought into your account.
            </p>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Both paths are consumer-directed. Importing a report you obtain yourself is free; monitoring is a paid membership billed by MyFreeScoreNow. No deletion, score increase, or bureau outcome is promised.
            </p>

            <div className="mt-8 grid gap-5 md:grid-cols-2">
              <section className="flex h-full flex-col rounded-xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Free option</p>
                <h2 className="mt-2 text-xl font-bold text-black dark:text-white">Import your report PDF</h2>
                <p className="mt-3 flex-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                  Download your Equifax, Experian, and TransUnion reports from{' '}
                  <a href="https://www.annualcreditreport.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                    annualcreditreport.com
                  </a>
                  , the free federally authorized source, then upload a PDF here for parsing and your confirmation.
                </p>
                <Link href="/report-import" className="mt-6 inline-flex items-center justify-center rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700">
                  Import my report free
                </Link>
              </section>

              <section className="flex h-full flex-col rounded-xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">Monitoring option</p>
                <h2 className="mt-2 text-xl font-bold text-black dark:text-white">Enroll in credit monitoring</h2>
                <p className="mt-3 flex-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                  Enroll through the credit bureau partner to make your report available for monitoring inside SI. Plans from $29.90/mo unless you cancel — membership and recurring billing are provided and processed by MyFreeScoreNow. An active membership includes Settle Pro (round 2+ escalation letters, unlimited letter analysis) at no extra charge.
                </p>
                <p className="mt-2 flex-1 text-xs leading-5 text-zinc-500 dark:text-zinc-500">
                  Settle In Peace earns a commission from the provider when you enroll through our link.
                </p>
                <Link href="/dashboard/credit" className="mt-6 inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700">
                  Review monitoring enrollment
                </Link>
              </section>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <div className="mx-auto max-w-[100rem] px-4 py-8 sm:px-6 lg:px-10">
        <header className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">Free consumer-directed software</p>
            <h1 className="mt-2 text-3xl font-bold text-black dark:text-white">Credit dispute workspace</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              SI analyzes negative items and drafts letters for your review. You decide what is accurate, print or download the letters free, or explicitly choose the Sprint Mail print-and-certified-mail service. No outcome is promised.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p className="font-semibold text-black dark:text-white">{items.length} tracked item{items.length === 1 ? '' : 's'}</p>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">{deletedCount > 0 ? `${deletedCount} item${deletedCount === 1 ? '' : 's'} reported deleted in your workspace` : 'No user-reported deletions in your workspace yet'}</p>
            {(summary?.aggregateDeletedItems || 0) > 0 ? <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-500">{summary?.aggregateDeletedItems} item{(summary?.aggregateDeletedItems || 0) === 1 ? '' : 's'} reported deleted across users</p> : null}
          </div>
        </header>

        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
          Educational software only — not legal advice and not a credit-repair service. Review each letter for factual accuracy before sending. Letters and outcomes you save are stored in your account so you can track rounds and export or print your own records.
        </div>

        {hasReportAccess && monitoringEnrolled === false && !monitoringPromoDismissed ? (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm dark:border-blue-900/60 dark:bg-blue-950/30 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-3xl">
              <p className="font-semibold text-blue-900 dark:text-blue-200">Disputes take weeks — know when your report changes.</p>
              <p className="mt-1 leading-6 text-blue-800/90 dark:text-blue-200/80">
                3-bureau credit monitoring from MyFreeScoreNow flags new accounts, inquiries, and score movement while your rounds are in flight. Plans from $29.90/mo, billed by MyFreeScoreNow until you cancel with them. Optional — never required for the free tools here. Settle In Peace may receive compensation from MyFreeScoreNow.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <a href="/dashboard/credit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                Review monitoring
              </a>
              <button
                aria-label="Dismiss"
                onClick={() => {
                  localStorage.setItem('si_monitoring_promo_dismissed', '1');
                  setMonitoringPromoDismissed(true);
                }}
                className="rounded-lg px-2 py-2 text-blue-400 hover:text-blue-600 dark:hover:text-blue-200"
              >
                ✕
              </button>
            </div>
          </div>
        ) : null}

        {/* Pipeline stepper — the answer to 'where am I in this process'.
            Six stages, deep-linked; the current stage carries its next action. */}
        {(() => {
          const steps = [
            { n: 1, label: 'Import report', hint: 'drag & drop your PDF', href: '/report-import' },
            { n: 2, label: 'Analyze items', hint: 'SI reviews negative accounts', href: '#analyze' },
            { n: 3, label: 'Generate letters', hint: 'round-1 packet, you review', href: '#round-packet' },
            { n: 4, label: 'Mail & send', hint: 'print free or Sprint Mail', href: '#round-packet' },
            { n: 5, label: 'Track the clock', hint: 'bureaus have ~30 days', href: '#timeline' },
            { n: 6, label: 'Record outcome', hint: 'then round 2 if needed', href: '#timeline' },
          ];
          return (
            <nav className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <ol className="flex flex-wrap items-center gap-y-3">
                {steps.map((step, i) => {
                  const done = step.n < pipelineStep;
                  const current = step.n === pipelineStep;
                  return (
                    <li key={step.n} className="flex items-center">
                      <a href={step.href} className="group flex items-center gap-2.5">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                          done
                            ? 'bg-emerald-500 text-white'
                            : current
                              ? 'bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-950'
                              : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500'
                        }`}>
                          {done ? '✓' : step.n}
                        </span>
                        <span>
                          <span className={`block text-sm font-semibold leading-tight ${
                            done ? 'text-emerald-700 dark:text-emerald-400'
                            : current ? 'text-blue-700 dark:text-blue-300'
                            : 'text-zinc-400 dark:text-zinc-500'
                          }`}>{step.label}</span>
                          <span className={`block text-sm leading-tight ${current ? 'text-blue-500 dark:text-blue-400' : 'text-zinc-400 dark:text-zinc-600'}`}>
                            {current ? `← you are here: ${step.hint}` : step.hint}
                          </span>
                        </span>
                      </a>
                      {i < steps.length - 1 ? <span className="mx-3 h-px w-6 bg-zinc-200 dark:bg-zinc-700 sm:w-8" /> : null}
                    </li>
                  );
                })}
              </ol>
            </nav>
          );
        })()}

        {proSuccess ? (
          <section className="mb-6 rounded-xl border-2 border-emerald-400 bg-emerald-50 p-5 shadow-sm dark:border-emerald-700 dark:bg-emerald-950/40">
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Payment received</p>
            <h2 className="mt-1 text-lg font-bold text-black dark:text-white">
              {proActivating ? 'Activating your Settle Pro membership…' : 'Settle Pro is active — welcome in'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-700 dark:text-zinc-300">
              {proActivating
                ? 'Your payment went through. Activation usually completes in a few seconds — this page updates itself when it lands.'
                : 'Your founding rate of $19.99/mo is locked for as long as you stay subscribed. Import all three bureaus for the full picture, and manage or cancel billing anytime from the membership panel below.'}
            </p>
            {!proActivating ? (
              <Link href="/report-import" className="mt-3 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                Import or resume your credit report →
              </Link>
            ) : null}
          </section>
        ) : null}
        <ProGraceBanner />
        <ProMembershipPanel />

        {(() => {
          // NEXT-STEP HERO — the page must answer "what do I do now?" in one
          // glance instead of presenting every section at equal weight.
          if (!items.length && !rounds.length) return null;
          const drafts = rounds.filter((r) => r.status === 'draft').sort((a, b) => b.roundNumber - a.roundNumber);
          const latestDraft = drafts[0];
          const sentRounds = rounds.filter((r) => r.status === 'sent');
          let hero: { title: string; body: string; cta: string; href: string; tone: string } | null = null;
          if (latestDraft) {
            hero = {
              title: `Your next step: review and mail your Round ${latestDraft.roundNumber} packet`,
              body: `Your letters are already drafted — nothing happens until they are printed, signed, and in the mail. ${drafts.length > 1 ? `You have ${drafts.length} draft rounds open; work the newest one — older duplicates can be removed from the timeline below.` : ''}`,
              cta: `Review and print Round ${latestDraft.roundNumber} →`,
              href: `/dashboard/disputes/print/${latestDraft.id}`,
              tone: 'border-blue-300 bg-blue-600 text-white',
            };
          } else if (items.some((i) => ['identified', 'letter_ready', 'resolved_verified', 'no_response'].includes(i.status))) {
            hero = {
              title: 'Your next step: pick your strongest items and generate a letter packet',
              body: 'Check the boxes on 1-3 high-priority items below, tell SI what is wrong with each one, then hit Generate round packet — you will land directly on your drafted letters.',
              cta: 'Go to your items ↓',
              href: '#round-packet',
              tone: 'border-blue-300 bg-blue-600 text-white',
            };
          } else if (sentRounds.length) {
            hero = {
              title: 'Your next step: watch the response clock',
              body: 'Your packet is mailed. Bureaus generally have around 30 days to respond — when mail arrives or the portal updates, record the outcome below so SI can plan the next round.',
              cta: 'View timeline ↓',
              href: '#timeline',
              tone: 'border-emerald-300 bg-emerald-700 text-white',
            };
          }
          if (!hero) return null;
          return (
            <section className={`mb-6 rounded-xl border p-5 shadow-sm ${hero.tone}`}>
              <p className="text-xs font-bold uppercase tracking-wide opacity-80">Don&apos;t lose the thread</p>
              <h2 className="mt-1 text-xl font-black">{hero.title}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 opacity-90">{hero.body}</p>
              <Link href={hero.href} className="mt-3 inline-block rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-blue-700 shadow-sm hover:bg-blue-50">
                {hero.cta}
              </Link>
            </section>
          );
        })()}

        {verificationRequired && (
          <div className="mb-6">
            <EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} />
          </div>
        )}

        {(error || notice) && (
          <div className={`mb-6 rounded-xl border p-4 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300' : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'}`}>
            {error || notice}
          </div>
        )}

        {items.length === 0 && !latestImport ? (
          <section className="mb-8 grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-600 to-blue-900 p-6 text-white shadow-sm dark:border-blue-900">
              <h2 className="text-2xl font-black">Start with your report</h2>
              <p className="mt-3 text-sm leading-6 text-blue-50">
                Import a credit report, then let the analyzer build a negative-item inventory. You can also enter items manually if you do not want to import a report.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link href="/report-import" className="rounded-lg bg-white px-4 py-2 text-center text-sm font-bold text-blue-700 hover:bg-blue-50">Import a report</Link>
                <Link href="/credit-disputes" className="rounded-lg border border-white/40 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-white/10">How this works</Link>
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="text-lg font-semibold text-black dark:text-white">What you control</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
                <li>You choose the items and strategy.</li>
                <li>You review and edit the facts before mailing.</li>
                <li>You choose free self-mailing or explicit Sprint Mail fulfillment and keep certified-mail tracking proof.</li>
                <li>You record the bureau or furnisher response.</li>
              </ul>
            </div>
          </section>
        ) : null}

        {(() => {
          const stage = activeStage ?? (STATUS_COLUMNS.find((c) => (grouped.get(c.key) || []).length > 0) || STATUS_COLUMNS[0]).key;
          const stageColumn = STATUS_COLUMNS.find((c) => c.key === stage) || STATUS_COLUMNS[0];
          const stageItems = grouped.get(stage) || [];
          const selectable = (item: DisputeItem) => ['identified', 'letter_ready', 'resolved_verified', 'resolved_updated', 'no_response'].includes(item.status);
          const toggleExpanded = (id: string) => setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
          });
          return (
            <section>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-black dark:text-white">Your dispute items</h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Check items for a bulk packet, or hit <span className="font-semibold text-red-600">Letter →</span> on one row for a single letter. Ranked strongest first — a few well-chosen items per round beats disputing everything.
                  </p>
                </div>
                {items.length ? (
                  <button onClick={selectTopPicks} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
                    Select SI&apos;s top 3 picks
                  </button>
                ) : null}
              </div>
              {/* Pipeline tracker — the whole round lifecycle at a glance. Click a stage to filter. */}
              <div className="flex snap-x gap-2 overflow-x-auto pb-2">
                {STATUS_COLUMNS.map((column) => {
                  const count = (grouped.get(column.key) || []).length;
                  const active = column.key === stage;
                  return (
                    <button
                      key={column.key}
                      onClick={() => setActiveStage(column.key)}
                      className={`flex min-w-[136px] flex-1 snap-start flex-col rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? 'border-zinc-900 bg-white shadow-sm dark:border-white dark:bg-zinc-900'
                          : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-black dark:text-white">
                        <span className={`inline-block h-2 w-2 rounded-full ${column.dot}`} />
                        {column.title}
                        <span className={`ml-auto rounded-full px-1.5 py-0.5 text-xs font-bold ${count ? 'bg-zinc-900 text-white dark:bg-white dark:text-black' : 'bg-zinc-200 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-500'}`}>{count}</span>
                      </span>
                      <span className="mt-0.5 text-xs leading-tight text-zinc-500 dark:text-zinc-400">{column.hint}</span>
                    </button>
                  );
                })}
              </div>

              {/* Stage items — compact scannable rows, expand for detail */}
              <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                {stageItems.length === 0 ? (
                  <p className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    No items in “{stageColumn.title}” yet{stage === 'identified' ? ' — analyze a report or add an item above' : ''}.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {stageItems.map((item) => {
                      const expanded = expandedIds.has(item.id);
                      const selected = selectedIds.has(item.id);
                      const canSelect = selectable(item);
                      return (
                        <li key={item.id} className={`transition ${selected ? 'bg-blue-50/70 dark:bg-blue-950/20' : ''}`}>
                          <div
                            className={`flex items-center gap-3 px-3 py-2.5 sm:px-4 ${canSelect ? 'cursor-pointer' : ''}`}
                            onClick={(e) => {
                              const target = e.target as HTMLElement;
                              if (target.closest('input, select, button, summary, details, a, label')) return;
                              if (canSelect) toggleSelected(item.id); else toggleExpanded(item.id);
                            }}
                          >
                            {canSelect ? (
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleSelected(item.id)}
                                aria-label={`Include ${item.furnisherName} in the next round packet`}
                                className="h-4 w-4 shrink-0 cursor-pointer accent-blue-600"
                              />
                            ) : null}
                            {rankById.get(item.id) ? (
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{rankById.get(item.id)}</span>
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="truncate font-semibold text-black dark:text-white">{item.furnisherName}</span>
                                <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{item.itemType.replace(/_/g, ' ')}</span>
                                {item.accountLast4 ? <span className="text-sm text-zinc-500 dark:text-zinc-400">•••• {item.accountLast4}</span> : null}
                                {item.priorityTier ? (
                                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TIER_STYLES[item.priorityTier]?.badge || ''}`}>{TIER_STYLES[item.priorityTier]?.label}</span>
                                ) : null}
                              </div>
                              {item.priorityRationale ? (
                                <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">{item.priorityRationale}</p>
                              ) : null}
                            </div>
                            <span className="hidden shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400 md:inline">{strategyLabel(item.strategy)}</span>
                            <span className="shrink-0 text-sm font-semibold text-zinc-700 dark:text-zinc-200">{money(item.balance)}</span>
                            {canSelect ? (
                              <button
                                onClick={() => {
                                  setSelectedIds(new Set([item.id]));
                                  document.getElementById('round-packet')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }}
                                className="hidden shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-sm font-bold text-white transition hover:bg-red-700 sm:inline"
                                title="Prepare a letter for just this item"
                              >
                                Letter →
                              </button>
                            ) : null}
                            <button
                              onClick={() => toggleExpanded(item.id)}
                              aria-label={expanded ? 'Collapse details' : 'Expand details'}
                              className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
                            >
                              <svg className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                            </button>
                          </div>

                          {expanded ? (
                            <div className="border-t border-zinc-100 px-4 py-3 dark:border-zinc-800 sm:px-12">
                              <dl className="grid grid-cols-2 gap-2 text-xs text-zinc-600 dark:text-zinc-400 sm:grid-cols-3">
                                <div><dt className="font-medium text-zinc-500">Balance</dt><dd>{money(item.balance)}</dd></div>
                                <div><dt className="font-medium text-zinc-500">Reported</dt><dd>{dateLabel(item.dateReported)}</dd></div>
                                <div className="col-span-2 sm:col-span-1"><dt className="font-medium text-zinc-500">Bureaus</dt><dd>{item.bureaus?.join(', ') || 'All bureaus'}</dd></div>
                              </dl>
                              <details open className="mt-3 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
                                <summary className="cursor-pointer font-semibold">SI recommendation: {strategyLabel(item.strategy)}</summary>
                                {item.priorityRationale ? (
                                  <p className={`mt-1 font-semibold ${item.priorityTier === 'high' ? 'text-red-700 dark:text-red-300' : item.priorityTier === 'medium' ? 'text-yellow-800 dark:text-yellow-300' : 'text-green-700 dark:text-green-300'}`}>{item.priorityRationale}</p>
                                ) : null}
                                <p className="mt-1">{item.siExplanation}</p>
                                {item.reasonCodes?.length ? <p className="mt-2 text-sm uppercase tracking-wide">Reason codes: {item.reasonCodes.join(', ')}</p> : null}
                              </details>
                              <div className="mt-3 flex flex-wrap items-end gap-3">
                                <label className="min-w-[180px] flex-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                  What seems wrong? — feeds the letter
                                  {assertionPicker(item)}
                                </label>
                                <label className="min-w-[180px] flex-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                  Strategy
                                  <select value={item.strategy} onChange={(e) => updateStrategy(item, e.target.value as Strategy)} className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
                                    <option value="factual_dispute">Factual dispute</option><option value="goodwill">Goodwill</option><option value="pay_for_delete">Pay-for-delete proposal</option>
                                  </select>
                                </label>
                                <button onClick={() => deleteItem(item)} disabled={busy === `delete-${item.id}`} className="pb-2 text-xs font-medium text-zinc-400 hover:text-red-600 disabled:opacity-50 dark:text-zinc-500 dark:hover:text-red-400">
                                  Remove item
                                </button>
                              </div>
                              {item.status === 'investigating' || item.status === 'mailed' ? (
                                <div className="mt-3 flex gap-2">
                                  <select value={outcomeDrafts[item.id] || ''} onChange={(e) => setOutcomeDrafts({ ...outcomeDrafts, [item.id]: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
                                    <option value="">Record outcome</option><option value="resolved_deleted">Deleted</option><option value="resolved_verified">Verified</option><option value="resolved_updated">Updated</option><option value="no_response">No response</option>
                                  </select>
                                  <button onClick={() => saveOutcome(item)} disabled={!outcomeDrafts[item.id] || busy === `outcome-${item.id}`} className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black">Save</button>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Sticky bulk action bar — one letter or many, same packet flow */}
              {selectedIds.size > 0 ? (
                <div className="sticky bottom-4 z-20 mt-3 flex items-center gap-3 rounded-xl border border-blue-300 bg-white px-4 py-3 shadow-lg dark:border-blue-700 dark:bg-zinc-900">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                    {selectedIds.size} item{selectedIds.size > 1 ? 's' : ''} selected for the next round packet
                  </p>
                  <button onClick={() => setSelectedIds(new Set())} className="text-xs font-medium text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">Clear</button>
                  <button
                    onClick={() => document.getElementById('round-packet')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700"
                  >
                    Prepare letter{selectedIds.size > 1 ? 's' : ''} ({selectedIds.size}) →
                  </button>
                </div>
              ) : null}
            </section>
          );
        })()}

        <section id="round-packet" className="mb-8 scroll-mt-6 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="font-semibold text-black dark:text-white">Round packet generator</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Enter the identity details bureaus need to match your file — prefilled from your profile and your credit report&apos;s personal-information section where available, so verify each field before generating. Then click the items you want to dispute on the cards below — SI ranks them strongest-first, and disputing a few well-chosen items per round is more credible than disputing everything at once. Review every letter before use.
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 lg:items-end">
              <button onClick={() => void generatePacket()} disabled={busy === 'generate' || selectedIds.size === 0} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {busy === 'generate' ? 'Drafting...' : selectedIds.size === 0 ? 'Select items to dispute below' : `Generate round packet (${selectedIds.size} selected)`}
              </button>
              {unresolved.length > 0 ? (
                <button onClick={selectTopPicks} className="text-xs font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400">
                  Select SI&apos;s top 3 picks
                </button>
              ) : null}
            </div>
          </div>

          {selectedIds.size > 0 ? (
            <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/20">
              <p className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                What is wrong with each selected item? Optional — your answer is stated in the letter in your name, and a specific factual dispute is stronger than a general one. Only pick what is true.
              </p>
              <div className="mt-2 space-y-2">
                {unresolved.filter((item) => selectedIds.has(item.id)).map((item) => (
                  <div key={`sel-${item.id}`} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="min-w-[140px] font-semibold text-zinc-700 dark:text-zinc-200">{item.furnisherName}</span>
                    {assertionPicker(item, true)}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {identityWarning ? (
            <div className="mt-4 rounded-lg border-2 border-amber-400 bg-amber-50 p-4 dark:border-amber-600 dark:bg-amber-950/40">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Your letters may be discarded without matching details</p>
              <p className="mt-1 text-sm leading-6 text-amber-800 dark:text-amber-300">
                Bureaus match mailed disputes to your file largely by date of birth and SSN — letters missing them are routinely rejected as unverifiable, and the round is wasted. Both are required: DOB in MM/DD/YYYY format and the last 4 of your SSN. If you would rather not type them here, you can write them on the printed letters by hand instead.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => setIdentityWarning(false)} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700">I&apos;ll add them above</button>
                <button onClick={() => void generatePacket(true)} disabled={busy === 'generate'} className="rounded-lg border border-amber-500 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:text-amber-200 dark:hover:bg-amber-900/40">I&apos;ll write them on the printed letters — continue</button>
              </div>
            </div>
          ) : null}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input value={identity.fullName} onChange={(e) => setIdentity({ ...identity, fullName: e.target.value })} placeholder="Full name" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white lg:col-span-2" />
            <select value={identity.suffix} onChange={(e) => setIdentity({ ...identity, suffix: e.target.value })} aria-label="Name suffix" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
              <option value="">Suffix</option><option>Jr.</option><option>Sr.</option><option>II</option><option>III</option><option>IV</option><option>V</option>
            </select>
            <input value={identity.addressLine1} onChange={(e) => setIdentity({ ...identity, addressLine1: e.target.value })} placeholder="Street address" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white lg:col-span-2" />
            <input value={identity.addressLine2} onChange={(e) => setIdentity({ ...identity, addressLine2: e.target.value })} placeholder="Apt/unit" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
            <input value={identity.city} onChange={(e) => setIdentity({ ...identity, city: e.target.value })} placeholder="City" aria-label="City" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white lg:col-span-2" />
            <select value={identity.state} onChange={(e) => setIdentity({ ...identity, state: e.target.value })} aria-label="State" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
              <option value="">State</option>
              {US_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <input maxLength={10} inputMode="numeric" value={identity.zip} onChange={(e) => setIdentity({ ...identity, zip: e.target.value.replace(/[^\d-]/g, '').slice(0, 10) })} placeholder="ZIP" aria-label="ZIP code" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
            <input inputMode="numeric" value={identity.dateOfBirth} onChange={(e) => setIdentity({ ...identity, dateOfBirth: formatDob(e.target.value) })} placeholder="DOB — MM/DD/YYYY *" aria-label="Date of birth, required" aria-required="true" className={`rounded-lg border bg-white px-3 py-2 text-sm dark:bg-zinc-950 dark:text-white lg:col-span-2 ${identityWarning && !dobValid(identity.dateOfBirth) ? 'border-red-400 dark:border-red-600' : 'border-zinc-300 dark:border-zinc-700'}`} />
            <input maxLength={4} inputMode="numeric" value={identity.ssnLast4} onChange={(e) => setIdentity({ ...identity, ssnLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="SSN last 4 *" aria-label="SSN last four, required" aria-required="true" className={`rounded-lg border bg-white px-3 py-2 text-sm dark:bg-zinc-950 dark:text-white lg:col-span-2 ${identityWarning && identity.ssnLast4.trim().length !== 4 ? 'border-red-400 dark:border-red-600' : 'border-zinc-300 dark:border-zinc-700'}`} />
          </div>
        </section>

        <SmsAlertsUpsell />

        <section id="timeline" className="mb-8 scroll-mt-6 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-semibold text-black dark:text-white">Round timeline</h2>
          {rounds.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">No rounds yet. Generate a packet when your item inventory is ready.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {rounds.map((round) => (
                <div key={round.id} className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="font-semibold text-black dark:text-white">Round {round.roundNumber} · {round.status}</p>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Created {dateLabel(round.createdAt)}{round.sentAt ? ` · mailed ${dateLabel(round.sentAt)}` : ''}
                      {round.responseDeadline ? <span className="font-semibold text-blue-600 dark:text-blue-400"> · bureau response due by {dateLabel(round.responseDeadline)}</span> : ''}
                    </p>
                    {sprintOrderForRound(round.id) ? (
                      <p className="mt-2 text-xs font-medium text-blue-700 dark:text-blue-300">
                        Sprint Mail {sprintOrderForRound(round.id)?.status.replace(/_/g, ' ')} — this round is marked mailed automatically when USPS/Lob reports the mailing event.
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/dashboard/disputes/print/${round.id}`} className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800">Review / print packet</Link>
                    {round.status === 'draft' && !sprintOrderForRound(round.id) ? <button onClick={() => markSent(round)} disabled={busy === `sent-${round.id}`} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">Mark mailed</button> : null}
                    {round.status === 'draft' ? <button onClick={() => deleteRound(round)} disabled={busy === `del-${round.id}`} className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-red-950/40 dark:hover:text-red-300">{busy === `del-${round.id}` ? 'Removing...' : 'Remove'}</button> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
          {activeDeadlines.length > 0 && (
            <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
              Next deadline: bureau response due by {dateLabel(activeDeadlines[0].responseDeadline)} for round {activeDeadlines[0].roundNumber}. Keep your certified-mail receipt and record the outcome when it arrives.
            </p>
          )}
        </section>

        {sprintOrders.length > 0 ? (
          <section className="mb-8">
            <div className="mb-4">
              <h2 className="font-semibold text-black dark:text-white">Sprint Mail tracking</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Printing and USPS Certified Mail tracking for packets you chose to have mailed. Tracking is factual mail status only; it does not predict or affect any bureau response.</p>
            </div>
            <SprintMailOrderList orders={sprintOrders} />
          </section>
        ) : null}

        {suggestions.length > 0 ? (
          <div className="mb-6 rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-5 shadow-sm dark:border-blue-900/60 dark:from-blue-950/40 dark:to-zinc-900">
            <p className="text-sm font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">SI suggestions — your next moves</p>
            <ul className="mt-3 space-y-3">
              {suggestions.slice(0, 3).map((sug) => (
                <li key={sug.id} className="flex flex-col gap-2 rounded-lg border border-zinc-100 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{sug.title}</p>
                    <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-600 dark:text-zinc-400">{sug.body}</p>
                    {sug.evidence ? <p className="mt-1 text-sm text-zinc-400 dark:text-zinc-500">{sug.evidence}</p> : null}
                  </div>
                  {sug.actionHref ? (
                    <a href={sug.actionHref} className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-center text-xs font-semibold text-white hover:bg-blue-700">
                      {sug.actionLabel || 'Open'}
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {latestImport ? (() => {
          const tls = dedupeTradelines(latestImport.tradelines ?? []);
          const negative = tls.filter(isNegativeTradeline);
          const positive = tls.filter((t) => !isNegativeTradeline(t));
          const openCount = tls.filter((t) => t.status === 'open').length;
          const totalBalances = tls.reduce((sum, t) => sum + (t.balance ?? 0), 0);
          // Legacy parses capped at 50k source chars AND 4k output tokens —
          // real reports truncated silently (missing whole account sections).
          // Anything imported before the parser upgrade is suspect.
          const chars = latestImport.sourceChars ?? 0;
          const parseSuspect =
            (chars >= 49_900 && chars <= 50_100) ||
            (chars >= 149_900 && chars <= 150_100) ||
            chars >= 399_900;
          const renderRow = (t: ReportTradeline, i: number) => {
            const neg = isNegativeTradeline(t);
            return (
              <li key={i} className="flex items-center gap-4 px-5 py-3.5">
                <div className={`h-2.5 w-2.5 shrink-0 rounded-full ${neg ? 'bg-red-500' : t.status === 'open' ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-black dark:text-white">{t.creditor || 'Unknown creditor'}</p>
                  <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {[
                      t.accountType,
                      t.status,
                      t.paymentStatus && t.paymentStatus !== 'current' ? t.paymentStatus : null,
                      t.accountNumberMasked,
                      t.dateOpened ? `opened ${t.dateOpened}` : null,
                    ].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-black dark:text-white">
                    {t.balance != null ? `$${t.balance.toLocaleString()}` : '—'}
                  </p>
                  {neg ? (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400">{t.paymentStatus || t.status || 'negative'}</p>
                  ) : t.paymentStatus === 'current' ? (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400">current</p>
                  ) : null}
                </div>
              </li>
            );
          };
          return (
            <section className="mb-8 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="border-b border-zinc-100 p-5 dark:border-zinc-800">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="font-semibold text-black dark:text-white">Your credit report</h2>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      {latestImport.bureau} · imported {dateLabel(latestImport.createdAt)}
                    </p>
                  </div>
                  <Link href="/report-import" className="text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400">Import a fresher report →</Link>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-zinc-50 p-3 text-center dark:bg-zinc-950">
                    <p className="text-xl font-bold text-black dark:text-white">{tls.length}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">total accounts</p>
                  </div>
                  <div className="rounded-lg bg-zinc-50 p-3 text-center dark:bg-zinc-950">
                    <p className="text-xl font-bold text-black dark:text-white">{openCount}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">open</p>
                  </div>
                  <div className={`rounded-lg p-3 text-center ${negative.length > 0 ? 'bg-red-50 dark:bg-red-950/40' : 'bg-zinc-50 dark:bg-zinc-950'}`}>
                    <p className={`text-xl font-bold ${negative.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-black dark:text-white'}`}>{negative.length}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">negative</p>
                  </div>
                  <div className="rounded-lg bg-zinc-50 p-3 text-center dark:bg-zinc-950">
                    <p className="text-xl font-bold text-black dark:text-white">${totalBalances.toLocaleString()}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">total balances</p>
                  </div>
                </div>

                {parseSuspect ? (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">⚠ This import may be incomplete</p>
                    <p className="mt-1 text-sm leading-6 text-amber-700 dark:text-amber-300/80">
                      This report hit the parser's character cap exactly, so the extraction was cut off mid-document — accounts can be missing and statuses or balances wrong.
                      {' '}<Link href="/report-import" className="font-semibold underline">Re-import the same PDF</Link> for a complete extraction.
                    </p>
                  </div>
                ) : null}

                {negative.length === 0 && !parseSuspect && items.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                      ✓ No negative items detected in the imported report
                    </p>
                    <p className="mt-1 text-sm leading-6 text-emerald-700 dark:text-emerald-300/80">
                      Every extracted account reads current. Worth a scan against the paper report — automated extraction can miss items, and you know your history best. If you know of a collection, late payment, or charge-off that isn&apos;t listed below, add it manually — the workspace treats it the same.
                    </p>
                  </div>
                ) : null}
              </div>

              {negative.length > 0 ? (
                <div>
                  <div className="flex items-center justify-between border-b border-red-100 bg-red-50/60 px-5 py-2.5 dark:border-red-900/40 dark:bg-red-950/20">
                    <h3 className="text-sm font-bold text-red-700 dark:text-red-300">Negative accounts ({negative.length})</h3>
                    <p className="text-xs text-red-600/80 dark:text-red-400/80">these are what the dispute analyzer works on</p>
                  </div>
                  <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {negative.map(renderRow)}
                  </ul>
                </div>
              ) : null}

              <div>
                <div className="border-b border-zinc-100 bg-zinc-50/60 px-5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/40">
                  <h3 className="text-sm font-bold text-zinc-700 dark:text-zinc-300">Positive &amp; other accounts ({positive.length})</h3>
                </div>
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {(showAllPositive ? positive : positive.slice(0, 6)).map(renderRow)}
                </ul>
                {positive.length > 6 ? (
                  <button
                    onClick={() => setShowAllPositive(!showAllPositive)}
                    className="w-full border-t border-zinc-100 px-5 py-2.5 text-center text-xs font-semibold text-blue-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-blue-400 dark:hover:bg-zinc-950"
                  >
                    {showAllPositive ? 'Show fewer' : `Show all ${positive.length} accounts`}
                  </button>
                ) : null}
              </div>

              {(() => {
                const contacts = (latestImport.bureauData?.creditorContacts || []).filter((c) => c?.name);
                if (!contacts.length) return null;
                return (
                  <div className="border-t border-zinc-100 px-5 py-3 dark:border-zinc-800">
                    <details>
                      <summary className="cursor-pointer text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                        Furnisher contact directory ({contacts.length}) — used in goodwill &amp; settlement letters
                      </summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {contacts.map((c, i) => (
                          <div key={i} className="rounded-md bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-950">
                            <p className="font-semibold text-zinc-800 dark:text-zinc-100">{c.name}</p>
                            {c.address ? <p className="whitespace-pre-line text-zinc-500 dark:text-zinc-400">{c.address}</p> : null}
                            {c.phone ? <p className="text-zinc-500 dark:text-zinc-400">{c.phone}</p> : null}
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 text-sm text-zinc-400 dark:text-zinc-500">
                        Extracted from your report&apos;s contact section — verify against the original before mailing. SI fills these into goodwill and settlement letters automatically.
                      </p>
                    </details>
                  </div>
                );
              })()}

              <div className="border-t border-zinc-100 px-5 py-3 dark:border-zinc-800">
                <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                  Balances are as-reported at import time and may be stale. Extraction is automated — verify against the original report before relying on any figure in a dispute letter.
                </p>
              </div>
            </section>
          );
        })() : null}

        <section className="mb-8 grid gap-6 lg:grid-cols-3">
          <div id="analyze" className="scroll-mt-6 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-semibold text-black dark:text-white">Analyze imported report</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Uses parsed tradelines already saved from report import.</p>
            <select value={selectedImport} onChange={(e) => setSelectedImport(e.target.value)} className="mt-4 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
              <option value="">Choose report import</option>
              {imports.map((record) => (
                <option key={record.id} value={record.id}>{record.bureau} · {dateLabel(record.createdAt)} · {record.tradelines?.length || 0} lines</option>
              ))}
            </select>
            <button onClick={analyzeImport} disabled={busy === 'analyze'} className="mt-3 w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              {busy === 'analyze' ? 'Analyzing...' : 'Analyze report items'}
            </button>

            <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <h3 className="text-sm font-semibold text-black dark:text-white">Got a letter from a creditor or collector?</h3>
              <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                Drop a photo or PDF — SI identifies what it is, which deadlines matter, and your honest options. Lawsuits always escalate to attorney guidance.
              </p>
              <a href="/correspondence" className="mt-2 inline-block rounded-lg border border-blue-600 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-zinc-950">
                Analyze a letter →
              </a>
            </div>
          </div>

          <form onSubmit={submitManual} className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-2">
            <h2 className="font-semibold text-black dark:text-white">Add item manually</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input required value={manual.furnisherName} onChange={(e) => setManual({ ...manual, furnisherName: e.target.value })} placeholder="Furnisher / creditor" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white sm:col-span-2" />
              <input maxLength={4} value={manual.accountLast4} onChange={(e) => setManual({ ...manual, accountLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="Last 4 (optional)" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
              <select value={manual.itemType} onChange={(e) => setManual({ ...manual, itemType: e.target.value })} className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
                <option value="collection">Collection</option><option value="chargeoff">Charge-off</option><option value="late_payment">Late payment</option><option value="medical">Medical</option><option value="inquiry">Inquiry</option><option value="public_record">Public record</option><option value="other">Other</option>
              </select>
              <input type="number" step="0.01" value={manual.balance} onChange={(e) => setManual({ ...manual, balance: e.target.value })} placeholder="Balance" className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
              <input type="date" value={manual.dateReported} onChange={(e) => setManual({ ...manual, dateReported: e.target.value })} className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
              <select value={manual.userAssertion} onChange={(e) => setManual({ ...manual, userAssertion: e.target.value })} className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
                <option value="">What seems wrong? (optional)</option><option value="never_mine">Not mine</option><option value="incorrect_balance">Wrong balance</option><option value="incorrect_dates">Wrong dates</option><option value="not_late">Payment was not late</option><option value="not_authorized">Not authorized</option>
              </select>
              <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                <input type="checkbox" checked={manual.intentToPay} onChange={(e) => setManual({ ...manual, intentToPay: e.target.checked })} className="rounded border-zinc-300" />
                May consider paying/resolving
              </label>
            </div>
            <textarea value={manual.notes} onChange={(e) => setManual({ ...manual, notes: e.target.value })} placeholder="Notes or facts you want reflected in the recommendation (optional)" rows={2} className="mt-3 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
            <button disabled={busy === 'add-item'} className="mt-3 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200">
              {busy === 'add-item' ? 'Adding...' : 'Add + analyze item'}
            </button>
          </form>
        </section>

        {upgradeReason ? (
          <div className="mb-8">
            <div data-pro-upsell id="pro-upgrade">
              <DisputeProUpsell reason={upgradeReason} />
            </div>
          </div>
        ) : null}

        {items.length > 0 && !goalDismissed && (!userGoal || goalEditing) ? (
          <section className="mb-8 rounded-xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 p-5 shadow-sm dark:border-emerald-700 dark:from-emerald-950/40 dark:to-teal-950/30">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-black dark:text-white">What are you fixing your credit for?</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                  Optional — your answer tailors SI&apos;s guidance to your actual goal. A 6-month homebuyer needs a different playbook than someone rebuilding long-term.
                </p>
              </div>
              <button onClick={() => { setGoalDismissed(true); localStorage.setItem('si_goal_dismissed', '1'); }} className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">Skip</button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {GOAL_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setGoalDraft({ ...goalDraft, goal: option.value })}
                  className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${goalDraft.goal === option.value ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:border-emerald-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {goalDraft.goal ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  When are you aiming for?
                  <select value={goalDraft.timeline} onChange={(e) => setGoalDraft({ ...goalDraft, timeline: e.target.value })} className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
                    <option value="">Choose a timeline</option>
                    {GOAL_TIMELINES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </label>
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  State (optional)
                  <input value={goalDraft.state} onChange={(e) => setGoalDraft({ ...goalDraft, state: e.target.value })} placeholder="CA" maxLength={2} className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm uppercase dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
                </label>
              </div>
            ) : null}
            {goalDraft.goal ? (
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 bg-white/70 p-3 dark:border-zinc-700 dark:bg-zinc-900/50">
                <input type="checkbox" checked={goalDraft.partnerContactConsent} onChange={(e) => setGoalDraft({ ...goalDraft, partnerContactConsent: e.target.checked })} className="mt-0.5 h-4 w-4 accent-emerald-600" />
                <span className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">{PARTNER_CONSENT_LANGUAGE}</span>
              </label>
            ) : null}
            <div className="mt-4 flex items-center gap-3">
              <button onClick={saveGoal} disabled={!goalDraft.goal || busy === 'goal'} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                {busy === 'goal' ? 'Saving...' : userGoal ? 'Update my goal' : 'Save my goal'}
              </button>
              {userGoal ? <button onClick={() => setGoalEditing(false)} className="text-xs font-medium text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300">Cancel</button> : null}
            </div>
          </section>
        ) : null}
        {items.length > 0 && userGoal && !goalEditing ? (
          <div className="mb-6 flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 dark:border-emerald-800 dark:bg-emerald-950/40">
            <span className="text-sm text-emerald-900 dark:text-emerald-200">
              <span className="font-semibold">Your goal:</span> {GOAL_OPTIONS.find((o) => o.value === userGoal.goal)?.label || userGoal.goal}
              {userGoal.timeline ? ` · ${GOAL_TIMELINES.find((t) => t.value === userGoal.timeline)?.label}` : ''}
              {userGoal.state ? ` · ${userGoal.state}` : ''}
            </span>
            <button onClick={() => setGoalEditing(true)} className="ml-auto text-xs font-semibold text-emerald-700 hover:text-emerald-900 dark:text-emerald-300">Edit</button>
          </div>
        ) : null}

      </div>
      {showAckGate ? (
        <ConsumerAcknowledgment
          initialStatus={ackStatus}
          onSigned={handleAckSigned}
          onCancel={() => setShowAckGate(false)}
        />
      ) : null}
    </div>
  );
}

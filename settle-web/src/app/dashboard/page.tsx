'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getAuthenticatedApi } from '../../lib/api';
import { getStoredUser, getStoredToken, isAuthenticated } from '../../lib/authUtils';
import ComplianceDisclosure from '../../components/ComplianceDisclosure';
import OnboardingPaths from '../../components/OnboardingPaths';
import SalesCRMDashboard from '../sales/SalesCRMDashboard';

interface UserProfile {
  id: string;
  email: string;
  role?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  createdAt?: string;
}

interface DebtProgress {
  summary: {
    totalDebt: number;
    totalOriginal: number;
    totalSaved: number;
    percentPaidDown: number;
    debtCount: number;
    settledCount: number;
    nextMilestonePct: number | null;
  };
  program: {
    status: string;
    totalEnrolledDebt: number;
    totalSettledAmount: number;
    totalSavedAmount: number;
    monthlyProgramPayment: number;
    programLengthMonths: number;
    monthNumber: number | null;
    expectedCompletionDate?: string;
    accountsEnrolled: number;
    accountsSettled: number;
    percentSettled: number;
  } | null;
  accounts: {
    id: string;
    name: string;
    status: string;
    balance: number;
    originalBalance: number;
    percentPaid: number;
  }[];
}

interface CreditMonitoringStatus {
  configured: boolean;
  enrolled: boolean;
  enrollment?: {
    id: string;
    status: 'pending' | 'active' | 'paused' | 'cancelled' | 'unenrolled';
    lastPulledAt?: string | null;
  };
  latestSnapshot?: {
    pulledAt: string;
    score: number | null;
    bureau: string | null;
  } | null;
  previousScore?: number | null;
  unreadAlerts?: number;
  refreshIntervalDays?: number;
}

interface ReportImportAccessRecord {
  id: string;
  status?: 'parsed' | 'confirmed' | 'failed';
  confirmedAt?: string | null;
}

interface Activity {
  id: string;
  type: string;
  description?: string;
  createdAt: string;
}

// Non-customer roles belong on their own dashboards — mirrors redirectByRole in login
function dashboardForRole(role?: string): string | null {
  if (role === 'provider') return '/portal';
  if (role === 'admin') return '/admin';
  return null;
}

function getUserFromToken(): any | null {
  const token = getStoredToken();
  if (!token) return null;
  try {
    let base64 = token.split('.')[1];
    base64 = base64.replace(/-/g, '+').replace(/_/g, '/');
    base64 = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(base64);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function userFromTokenPayload(payload: any): UserProfile | null {
  if (!payload) return null;
  const id = payload.sub || payload.id;
  const email = payload.email;
  if (!id || !email) return null;
  return {
    id,
    email,
    role: payload.role,
    firstName: payload.firstName,
    lastName: payload.lastName,
  };
}

function money(value?: number | null): string {
  return `$${(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function clampPct(value?: number | null): number {
  return Math.max(0, Math.min(100, Math.round(value ?? 0)));
}

function shortDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function activityLabel(type: string): string {
  return type.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

type CreditState = 'unknown' | 'unavailable' | 'not-started' | 'pending' | 'active';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [progress, setProgress] = useState<DebtProgress | null>(null);
  const [creditStatus, setCreditStatus] = useState<CreditMonitoringStatus | null>(null);
  const [reportImports, setReportImports] = useState<ReportImportAccessRecord[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const applyProfile = (profile: UserProfile): boolean => {
      const dest = dashboardForRole(profile.role);
      if (dest) {
        router.push(dest);
        return false;
      }
      if (!cancelled) {
        setUser((previous) => {
          if (!previous) return profile;
          const unchanged =
            previous.id === profile.id &&
            previous.email === profile.email &&
            previous.role === profile.role &&
            previous.firstName === profile.firstName &&
            previous.lastName === profile.lastName;
          return unchanged ? previous : { ...previous, ...profile };
        });
      }
      return true;
    };

    const loadProfileInBackground = () => {
      const apiCall = getAuthenticatedApi();
      apiCall<UserProfile>('/auth/profile', { method: 'GET' })
        .then((profile) => {
          if (!cancelled) applyProfile(profile);
        })
        .catch(() => {
          // Non-fatal: the cached profile is enough to render the recovery
          // dashboard. Auth failures are handled by the authenticated API wrapper.
        });
    };

    const initialize = async () => {
      if (typeof window !== 'undefined' && !isAuthenticated()) {
        router.push('/login');
        return;
      }

      const stored = getStoredUser() as UserProfile | null;
      const tokenUser = userFromTokenPayload(getUserFromToken());
      const cachedUser = stored?.id && stored?.email ? stored : tokenUser;

      // Fast paths for staff roles — do not make consumers wait on profile APIs
      // before rendering their own workspace.
      const cachedDest = dashboardForRole(cachedUser?.role);
      if (cachedDest) {
        router.push(cachedDest);
        return;
      }
      if (cachedUser?.role === 'sales') {
        if (!cancelled) {
          setUser(cachedUser);
          setLoading(false);
        }
        return;
      }

      if (cachedUser) {
        if (!cancelled) {
          setUser(cachedUser);
          setLoading(false);
        }
        loadProfileInBackground();
        return;
      }

      // No trustworthy cached profile — fetch it before rendering.
      try {
        const apiCall = getAuthenticatedApi();
        const profile = await apiCall<UserProfile>('/auth/profile', { method: 'GET' });
        if (!cancelled && applyProfile(profile)) {
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError('We could not load your account. Please try signing in again.');
          setLoading(false);
        }
      }
    };

    initialize();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const userKey = user ? `${user.id}:${user.email}:${user.role ?? ''}` : '';

  useEffect(() => {
    if (!userKey || user?.role === 'sales') return;
    let cancelled = false;

    const loadDashboardData = async () => {
      setDataLoading(true);
      const apiCall = getAuthenticatedApi();
      const [progressResult, activitiesResult, creditResult, importsResult] = await Promise.allSettled([
        apiCall<DebtProgress>('/debts/progress', { method: 'GET' }),
        apiCall<Activity[]>('/activities', { method: 'GET' }),
        apiCall<CreditMonitoringStatus>('/credit-monitoring/status', { method: 'GET' }),
        apiCall<ReportImportAccessRecord[]>('/report-import', { method: 'GET' }),
      ]);

      if (cancelled) return;
      setProgress(progressResult.status === 'fulfilled' ? progressResult.value : null);
      setActivities(
        activitiesResult.status === 'fulfilled' && Array.isArray(activitiesResult.value)
          ? activitiesResult.value
          : [],
      );
      setCreditStatus(creditResult.status === 'fulfilled' ? creditResult.value : null);
      setReportImports(
        importsResult.status === 'fulfilled' && Array.isArray(importsResult.value)
          ? importsResult.value
          : [],
      );
      setDataLoading(false);
    };

    loadDashboardData();
    return () => {
      cancelled = true;
    };
    // userKey changes only when the identity/role actually changes, avoiding a
    // duplicate fetch when the background profile refresh returns the same user.
  }, [userKey, user?.role]);

  const debtCount = progress?.summary.debtCount ?? 0;

  const creditState: CreditState = useMemo(() => {
    if (!creditStatus) return 'unknown';
    if (!creditStatus.configured) return 'unavailable';
    if (!creditStatus.enrolled) return 'not-started';
    return creditStatus.enrollment?.status === 'active' ? 'active' : 'pending';
  }, [creditStatus]);

  const hasReportAccess = useMemo(() => {
    const completedImport = reportImports.some((record) => record.status === 'confirmed' || Boolean(record.confirmedAt));
    const monitoringEnrollment =
      creditStatus?.enrolled === true && ['active', 'pending'].includes(creditStatus.enrollment?.status ?? '');
    return completedImport || monitoringEnrollment;
  }, [creditStatus, reportImports]);

  const hero = useMemo(() => {
    if (!hasReportAccess) {
      return {
        step: 'Step 1 · Get your credit report',
        title: 'Import your report or enroll in monitoring',
        body: 'SI uses your actual credit report to identify accounts and negative items you may choose to review or dispute. Start with a free report import, or choose credit monitoring: plans from $29.90/mo, billed by MyFreeScoreNow.',
        primary: { href: '/report-import', label: 'Import your report free' },
        secondary: { href: '/dashboard/credit', label: 'Review credit monitoring' },
      };
    }
    if (debtCount === 0) {
      return {
        step: 'Step 1 · Build your snapshot',
        title: 'Import your credit report',
        body: 'Your credit report is the fastest way to find collection accounts, balances, and inaccuracies. Import it once, then choose the right relief path for each account.',
        primary: { href: '/report-import', label: 'Import your credit report' },
        secondary: { href: '/debts', label: 'Add a debt manually' },
      };
    }
    if (creditState === 'pending') {
      return {
        step: 'Step 3 · Finish monitoring setup',
        title: 'Finish activating credit monitoring',
        body: 'Your monitoring enrollment is started but not active yet. Finish the setup so score changes, new accounts, and inquiries are tracked while your relief work proceeds.',
        primary: { href: '/dashboard/credit/enroll', label: 'Finish credit setup' },
        secondary: { href: '/relief-options#letter-generator', label: 'Open letter tools' },
      };
    }
    if (creditState === 'active') {
      return {
        step: 'Step 3 · Monitor and escalate',
        title: 'Monitor progress and escalate when needed',
        body: 'Your debts are tracked and monitoring is active. Watch for report changes, keep proof of every response, and escalate unresolved collection issues with a CFPB complaint packet.',
        primary: { href: '/dashboard/credit', label: 'Open credit monitoring' },
        secondary: { href: '/relief-options#letter-generator', label: 'Build a CFPB packet' },
      };
    }
    return {
      step: 'Step 2 · Take action',
      title: 'Generate your relief letters',
      body: 'You have debt data to work from. Turn it into action with validation, hardship, cease-communication, or escalation documents — generated in-session and reviewed by you before anything is sent.',
      primary: { href: '/relief-options#letter-generator', label: 'Generate your letters' },
      secondary: { href: '/relief-options', label: 'Compare relief options' },
    };
  }, [creditState, debtCount, hasReportAccess]);

  const journeySteps = useMemo(() => {
    const pastLettersStep = creditState === 'pending' || creditState === 'active';
    return [
      {
        title: 'Build your snapshot',
        description: 'Import your report, enroll in monitoring, or add debts',
        complete: hasReportAccess,
        current: !hasReportAccess,
      },
      {
        title: 'Take paper action',
        description: 'Generate and send the right letters',
        complete: pastLettersStep,
        current: debtCount > 0 && !pastLettersStep,
      },
      {
        title: 'Monitor and escalate',
        description: 'Track credit changes and escalate non-response',
        complete: creditState === 'active',
        current: creditState === 'pending' || creditState === 'active',
      },
    ];
  }, [creditState, debtCount, hasReportAccess]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-zinc-50 dark:bg-black">
        <div className="text-zinc-600 dark:text-zinc-400">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-zinc-50 dark:bg-black px-4">
        <div className="max-w-md rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-zinc-900 p-6 text-center">
          <p className="text-red-600 dark:text-red-400">{error}</p>
          <Link href="/login" className="mt-4 inline-block text-sm font-semibold text-blue-600 dark:text-blue-400">
            Return to login
          </Link>
        </div>
      </div>
    );
  }

  // Sales users see the CRM dashboard — check user.role directly, no separate state
  if (user?.role === 'sales') {
    return <SalesCRMDashboard initialUser={user} />;
  }

  const firstName = user?.firstName || user?.email?.split('@')[0] || 'there';
  const percentPaid = clampPct(progress?.summary.percentPaidDown);
  const latestScore = creditStatus?.latestSnapshot?.score ?? null;
  const scoreDelta =
    latestScore != null && creditStatus?.previousScore != null ? latestScore - creditStatus.previousScore : null;
  const visibleActivities = activities.slice(0, 5);

  const quickTools = [
    {
      href: '/relief-options#letter-generator',
      title: 'Relief Options & Letters',
      description: 'Validation, hardship, cease-communication, and escalation documents.',
    },
    {
      href: '/report-import',
      title: 'Import Report',
      description: 'Pull accounts and balances out of your credit report.',
    },
    {
      href: '/relief-options#letter-generator',
      title: 'CFPB Complaint Packet',
      description: 'Build a self-file escalation packet for consumerfinance.gov.',
    },
    {
      href: '/assessment',
      title: 'Assessment',
      description: 'Retake the assessment when your income, debts, or goals change.',
    },
    {
      href: '/dashboard/funding',
      title: 'Business Funding',
      description: 'VIP lender matches built on real criteria — unlocks as your score and intake progress.',
    },
    {
      href: '/dashboard/card-stack',
      title: 'Card Stack',
      description: 'Pick up to 10 cards — applications sequenced over time so hard inquiries never fire in a burst.',
    },
    {
      href: '/dashboard/specialty-bureaus',
      title: 'Specialty Bureaus',
      description: 'LexisNexis, ChexSystems, Innovis — freeze your files, request your reports, dispute errors.',
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-black dark:text-white">Welcome back, {firstName}</h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Here is where you are in your recovery — and the next useful action to take.
          </p>
        </div>

        {/* Recovery hero: answers "where am I?" and "what do I do next?" */}
        <section className="overflow-hidden rounded-xl border border-blue-200 dark:border-blue-900 bg-gradient-to-br from-blue-600 via-blue-700 to-blue-900 text-white shadow-md">
          <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.35fr_1fr] lg:items-center">
            <div>
              {dataLoading ? (
                <div className="animate-pulse space-y-4">
                  <div className="h-3 w-40 rounded bg-white/30" />
                  <div className="h-9 w-full max-w-md rounded bg-white/30" />
                  <div className="h-4 w-full max-w-xl rounded bg-white/20" />
                  <div className="h-10 w-48 rounded-lg bg-white/30" />
                </div>
              ) : (
                <>
                  <p className="text-sm font-semibold uppercase tracking-wide text-blue-100">{hero.step}</p>
                  <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{hero.title}</h2>
                  <p className="mt-4 max-w-2xl text-sm leading-6 text-blue-50 sm:text-base">{hero.body}</p>
                  <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <Link
                      href={hero.primary.href}
                      className="inline-flex items-center justify-center rounded-lg bg-white px-5 py-3 text-sm font-bold text-blue-700 shadow-sm transition-colors hover:bg-blue-50"
                    >
                      {hero.primary.label}
                    </Link>
                    <Link
                      href={hero.secondary.href}
                      className="inline-flex items-center justify-center rounded-lg border border-white/40 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      {hero.secondary.label}
                    </Link>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-xl bg-white/10 p-5 ring-1 ring-white/20 backdrop-blur">
              <p className="text-sm font-semibold text-blue-50">Your recovery journey</p>
              <div className="mt-4 space-y-4">
                {journeySteps.map((step, index) => (
                  <div key={step.title} className="flex gap-3">
                    <div
                      className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        step.complete
                          ? 'bg-emerald-300 text-emerald-950'
                          : step.current
                            ? 'bg-white text-blue-700'
                            : 'bg-white/20 text-blue-50'
                      }`}
                    >
                      {step.complete ? '✓' : index + 1}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">{step.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-blue-100">{step.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {!dataLoading && !hasReportAccess ? <OnboardingPaths /> : null}

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Debts summary — the real account state, not static account metadata */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm lg:col-span-2">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-black dark:text-white">Debt snapshot</h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Balances and payoff movement from your tracked accounts.</p>
              </div>
              <Link href="/debts" className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                Manage debts →
              </Link>
            </div>

            {dataLoading ? (
              <div className="mt-6 animate-pulse space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div className="h-16 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
                  <div className="h-16 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
                  <div className="h-16 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
                </div>
                <div className="h-3 rounded-full bg-zinc-100 dark:bg-zinc-800" />
              </div>
            ) : !progress ? (
              <div className="mt-6 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 p-4">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Your debt snapshot could not be loaded right now. You can still open your debt list or import a report.
                </p>
                <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
                  <Link href="/debts" className="text-blue-600 dark:text-blue-400 hover:underline">Open My Debts</Link>
                  <Link href="/report-import" className="text-blue-600 dark:text-blue-400 hover:underline">Import report</Link>
                </div>
              </div>
            ) : debtCount === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 p-5">
                <p className="text-sm font-medium text-black dark:text-white">No debts tracked yet</p>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Start with an import for the complete picture, or add one account manually.
                </p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <Link href="/report-import" className="rounded-lg bg-blue-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-blue-700">
                    Import credit report
                  </Link>
                  <Link href="/debts" className="rounded-lg bg-zinc-100 dark:bg-zinc-800 px-4 py-2 text-center text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700">
                    Add first debt
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Total debt</p>
                    <p className="mt-1 text-2xl font-bold text-black dark:text-white">{money(progress.summary.totalDebt)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Accounts</p>
                    <p className="mt-1 text-2xl font-bold text-black dark:text-white">{progress.summary.debtCount}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Paid down</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">{percentPaid}%</p>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                    <span>{money(progress.summary.totalDebt)} remaining of {money(progress.summary.totalOriginal)}</span>
                    {progress.summary.totalSaved > 0 ? <span>{money(progress.summary.totalSaved)} eliminated</span> : <span>{progress.summary.settledCount} settled</span>}
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div className="h-2.5 rounded-full bg-emerald-500" style={{ width: `${percentPaid}%` }} />
                  </div>
                </div>

                {progress.program ? (
                  <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-black dark:text-white">Settlement program</p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        {progress.program.monthNumber != null && progress.program.programLengthMonths
                          ? `Month ${progress.program.monthNumber} of ${progress.program.programLengthMonths}`
                          : progress.program.status}
                      </p>
                    </div>
                    <div className="mt-3 h-2 rounded-full bg-blue-100 dark:bg-blue-950">
                      <div className="h-2 rounded-full bg-blue-600" style={{ width: `${clampPct(progress.program.percentSettled)}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                      {money(progress.program.totalSettledAmount)} settled · {progress.program.accountsSettled}/{progress.program.accountsEnrolled} accounts resolved
                    </p>
                  </div>
                ) : null}

                {progress.accounts.length > 0 ? (
                  <div className="space-y-3">
                    {progress.accounts.slice(0, 3).map((account) => (
                      <div key={account.id} className="flex items-center gap-3">
                        <span className="w-32 truncate text-xs font-medium text-zinc-600 dark:text-zinc-400">{account.name}</span>
                        <div className="h-1.5 flex-1 rounded-full bg-zinc-200 dark:bg-zinc-800">
                          <div
                            className={`h-1.5 rounded-full ${account.status === 'settled' ? 'bg-emerald-500' : 'bg-blue-500'}`}
                            style={{ width: `${clampPct(account.percentPaid)}%` }}
                          />
                        </div>
                        <span className="w-16 text-right text-xs text-zinc-500 dark:text-zinc-400">
                          {account.status === 'settled' ? 'settled' : `${clampPct(account.percentPaid)}%`}
                        </span>
                      </div>
                    ))}
                    {progress.accounts.length > 3 ? (
                      <Link href="/debts" className="inline-block text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                        View all {progress.accounts.length} accounts →
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </section>

          {/* Credit monitoring state */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-black dark:text-white">Credit monitoring</h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Know when your report or score changes.</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  creditState === 'active'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : creditState === 'pending'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                {dataLoading ? 'Loading' : creditState === 'active' ? 'Active' : creditState === 'pending' ? 'Pending' : creditState === 'unavailable' ? 'Unavailable' : creditState === 'unknown' ? 'Unknown' : 'Not started'}
              </span>
            </div>

            {dataLoading ? (
              <div className="mt-6 animate-pulse space-y-3">
                <div className="h-12 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
                <div className="h-4 rounded bg-zinc-100 dark:bg-zinc-800" />
                <div className="h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
              </div>
            ) : creditState === 'active' ? (
              <div className="mt-6 space-y-5">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Latest score</p>
                  <div className="mt-1 flex items-end gap-2">
                    <p className="text-3xl font-bold text-black dark:text-white">{latestScore ?? '—'}</p>
                    {scoreDelta != null && scoreDelta !== 0 ? (
                      <p className={`pb-1 text-sm font-semibold ${scoreDelta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {scoreDelta > 0 ? '+' : ''}{scoreDelta}
                      </p>
                    ) : null}
                  </div>
                  {creditStatus?.latestSnapshot?.pulledAt ? (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Pulled {shortDate(creditStatus.latestSnapshot.pulledAt)}</p>
                  ) : null}
                </div>
                <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/60 p-3 text-sm text-zinc-600 dark:text-zinc-400">
                  {(creditStatus?.unreadAlerts ?? 0) > 0
                    ? `${creditStatus?.unreadAlerts} unread alert${creditStatus?.unreadAlerts === 1 ? '' : 's'} need review.`
                    : 'No unread credit alerts right now.'}
                </div>
                <Link href="/dashboard/credit" className="block rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-blue-700">
                  Review credit activity
                </Link>
              </div>
            ) : creditState === 'pending' ? (
              <div className="mt-6 space-y-4">
                <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                  Enrollment has started, but monitoring is not active yet. Finish the setup so changes can be detected automatically.
                </p>
                <Link href="/dashboard/credit/enroll" className="block rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-blue-700">
                  Finish setup
                </Link>
              </div>
            ) : creditState === 'unavailable' ? (
              <div className="mt-6 space-y-4">
                <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                  Credit monitoring is temporarily unavailable. Your debt tools remain available while the service is being configured.
                </p>
                <Link href="/dashboard/credit" className="block rounded-lg bg-zinc-100 dark:bg-zinc-800 px-4 py-2.5 text-center text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700">
                  Check status
                </Link>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {creditState === 'unknown' ? (
                  <>
                    <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                      Monitoring status could not be refreshed from here. Open the monitoring page to retry and review your enrollment.
                    </p>
                    <Link href="/dashboard/credit" className="block rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-blue-700">
                      Check monitoring status
                    </Link>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Status could not be refreshed; opening the monitoring page will retry.</p>
                  </>
                ) : (
                  <>
                    <ul className="space-y-2.5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                      <li className="flex gap-2"><span className="text-blue-600 dark:text-blue-400">✓</span> All 3-bureau scores and report now, with a new 3-bureau report monthly</li>
                      <li className="flex gap-2"><span className="text-blue-600 dark:text-blue-400">✓</span> Catch new collections, inquiries, and balance movement while you dispute</li>
                      <li className="flex gap-2"><span className="text-blue-600 dark:text-blue-400">✓</span> Soft inquiries only — checking does not affect your credit score</li>
                    </ul>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">
                      Plans from <span className="font-semibold text-black dark:text-white">$29.90/month</span>, billed by MyFreeScoreNow until you cancel with them.
                    </p>
                    <Link href="/dashboard/credit" className="block rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-blue-700">
                      Set up monitoring
                    </Link>
                    <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                      Optional — the free self-print dispute tools do not require it. Settle In Peace may receive compensation from MyFreeScoreNow.
                    </p>
                  </>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Compact recovery tools */}
        <section className="mt-8">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white">Recovery tools</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">The actions that move a file forward — not marketing links.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {quickTools.map((tool) => (
              <Link
                key={tool.title}
                href={tool.href}
                className="group rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-sm transition-colors hover:border-blue-300 dark:hover:border-blue-800"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-semibold text-black dark:text-white">{tool.title}</h3>
                  <span className="text-blue-600 dark:text-blue-400 transition-transform group-hover:translate-x-0.5">→</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{tool.description}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Recent activity — compact, with account metadata intentionally demoted to settings */}
        <section className="mt-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-black dark:text-white">Recent activity</h2>
            <Link href="/settings" className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              Account settings →
            </Link>
          </div>
          {dataLoading ? (
            <div className="animate-pulse space-y-3">
              <div className="h-4 rounded bg-zinc-100 dark:bg-zinc-800" />
              <div className="h-4 rounded bg-zinc-100 dark:bg-zinc-800" />
              <div className="h-4 w-2/3 rounded bg-zinc-100 dark:bg-zinc-800" />
            </div>
          ) : visibleActivities.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">No recent activity to display.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {visibleActivities.map((activity) => (
                <li key={activity.id} className="flex items-center justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-black dark:text-white">{activityLabel(activity.type)}</p>
                    {activity.description ? (
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{activity.description}</p>
                    ) : null}
                  </div>
                  <time className="flex-shrink-0 text-xs text-zinc-400" dateTime={activity.createdAt}>
                    {shortDate(activity.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Share monitoring — MFSN referral program link */}
        <section className="mt-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-lg font-semibold text-black dark:text-white">Know someone who should be watching their credit?</h2>
              <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Share 3-bureau credit monitoring from MyFreeScoreNow — scores and reports now, with a fresh report monthly.
              </p>
              <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                This is a referral link — Settle In Peace may earn compensation from MyFreeScoreNow when someone enrolls through it.
              </p>
            </div>
            <a
              href="https://myfreescorenow.com/company/reference-affiliate-request/U2c4cDc4amc="
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="shrink-0 rounded-lg border border-blue-600 px-5 py-2.5 text-center text-sm font-semibold text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
            >
              Share monitoring →
            </a>
          </div>
        </section>

        <div className="mt-8">
          <ComplianceDisclosure />
        </div>
      </div>
    </div>
  );
}

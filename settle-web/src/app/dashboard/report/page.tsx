'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { getAuthenticatedApi } from '../../../lib/api';
import { isCreditToolsEntitlementRequired } from '@/lib/creditToolsGate';
import DisputeProUpsell from '@/components/DisputeProUpsell';
import { isAuthenticated } from '../../../lib/authUtils';

/** Tri-bureau report viewer — modeled on the monitoring-dashboard UX
 *  (scores, per-bureau summaries, comparison tables) because the
 *  cross-bureau mismatches are the dispute product's ammunition. */

interface BureauSummary {
  totalAccounts?: number | null;
  openAccounts?: number | null;
  positiveAccounts?: number | null;
  negativeAccounts?: number | null;
  totalCreditLimit?: number | null;
  availableCredit?: number | null;
  utilizationPct?: number | null;
  inquiryCount?: number | null;
  publicRecords?: number | null;
  averageAgeYears?: number | null;
}

interface InfoVariant {
  value: string;
  bureaus: string[];
  current?: boolean | null;
  updated?: string | null;
}

interface BureauData {
  scores?: { model?: string | null; asOf?: string | null; equifax?: number | null; experian?: number | null; transunion?: number | null };
  personalInfo?: {
    names?: InfoVariant[];
    birthYear?: InfoVariant[];
    addresses?: InfoVariant[];
    employers?: InfoVariant[];
    ssnMasked?: string | null;
  };
  inquiries?: { creditor: string; date?: string | null; bureau?: string | null; type?: string | null }[];
  accountMatrix?: {
    name: string;
    eq?: { n?: string | null; m?: string | null; c?: string | null; p?: string | null; b?: number | null } | null;
    exp?: { n?: string | null; m?: string | null; c?: string | null; p?: string | null; b?: number | null } | null;
    tu?: { n?: string | null; m?: string | null; c?: string | null; p?: string | null; b?: number | null } | null;
  }[];
  bureauSummaries?: { equifax?: BureauSummary; experian?: BureauSummary; transunion?: BureauSummary };
}

interface DiffResult {
  available: boolean;
  reason?: string;
  previousImportAt?: string;
  latestImportAt?: string;
  added?: { creditor: string; accountType: string; balance: number | null; status: string | null }[];
  removed?: { creditor: string; accountType: string; balance: number | null; status: string | null }[];
  changed?: { creditor: string; accountNumberMasked: string | null; changes: { field: string; before: string | null; after: string | null }[] }[];
  scoreDelta?: Record<string, { before: number; after: number; delta: number }>;
}

interface ExtractionMeta { pass2?: string; pass3?: string; at?: string }

interface ImportRecord {
  id: string;
  bureau: string;
  createdAt: string;
  bureauData?: BureauData;
  tradelines?: { creditor: string; accountType: string; balance: number | null; status: string | null; paymentStatus: string | null; accountNumberMasked: string | null; dateOpened: string | null }[];
}

const BUREAUS = [
  { key: 'equifax', label: 'Equifax', color: 'text-red-600', chip: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' },
  { key: 'experian', label: 'Experian', color: 'text-blue-600', chip: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' },
  { key: 'transunion', label: 'TransUnion', color: 'text-purple-600', chip: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300' },
] as const;

function scoreBand(score?: number | null): { label: string; color: string } {
  if (!score) return { label: 'No score', color: '#a1a1aa' };
  if (score < 580) return { label: 'Poor', color: '#ef4444' };
  if (score < 670) return { label: 'Fair', color: '#eab308' };
  if (score < 740) return { label: 'Good', color: '#84cc16' };
  if (score < 800) return { label: 'Very good', color: '#22c55e' };
  return { label: 'Excellent', color: '#10b981' };
}

/** Semicircular score gauge — 300-850 scale with color bands, SVG arc. */
function ScoreGauge({ score }: { score?: number | null }) {
  const min = 300;
  const max = 850;
  const pct = score ? Math.max(0, Math.min(1, (score - min) / (max - min))) : 0;
  const band = scoreBand(score);
  // Arc from -180° to 0° (upper semicircle), radius 80, center (100,100)
  const r = 80;
  const cx = 100;
  const cy = 95;
  const arc = (from: number, to: number) => {
    const start = { x: cx + r * Math.cos(Math.PI + (from * Math.PI)), y: cy + r * Math.sin(Math.PI + (from * Math.PI)) };
    const end = { x: cx + r * Math.cos(Math.PI + (to * Math.PI)), y: cy + r * Math.sin(Math.PI + (to * Math.PI)) };
    return `M ${start.x} ${start.y} A ${r} ${r} 0 0 1 ${end.x} ${end.y}`;
  };
  // Color zones as fractions of the 300-850 scale
  const zones = [
    { to: (580 - min) / (max - min), color: '#ef4444' },   // poor — red
    { to: (670 - min) / (max - min), color: '#eab308' },   // fair — yellow
    { to: (740 - min) / (max - min), color: '#84cc16' },   // good — light green
    { to: (800 - min) / (max - min), color: '#22c55e' },   // very good — green
    { to: 1, color: '#10b981' },                            // excellent — emerald
  ];
  let from = 0;
  const needleAngle = Math.PI + pct * Math.PI;
  const nx = cx + (r - 18) * Math.cos(needleAngle);
  const ny = cy + (r - 18) * Math.sin(needleAngle);
  return (
    <svg viewBox="0 0 200 115" className="w-full max-w-[240px]">
      {zones.map((zone, i) => {
        const path = arc(from, zone.to);
        const el = <path key={i} d={path} fill="none" stroke={zone.color} strokeWidth="14" strokeLinecap="butt" opacity="0.85" />;
        from = zone.to;
        return el;
      })}
      {score ? <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#18181b" strokeWidth="3" strokeLinecap="round" className="dark:stroke-white" /> : null}
      <circle cx={cx} cy={cy} r="5" fill="#18181b" className="dark:fill-white" />
      <text x={cx} y={cy - 26} textAnchor="middle" className="fill-zinc-900 text-2xl font-bold dark:fill-white" fontSize="26" fontWeight="800">{score ?? '—'}</text>
      <text x={cx} y={cy - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill={band.color}>{band.label}</text>
      <text x="12" y="112" fontSize="9" className="fill-zinc-400">300</text>
      <text x="178" y="112" fontSize="9" className="fill-zinc-400">850</text>
    </svg>
  );
}

function money(value?: number | null): string {
  if (value == null) return '—';
  return `$${Number(value).toLocaleString()}`;
}

export default function CreditReportPage() {
  const router = useRouter();
  const [record, setRecord] = useState<ImportRecord | null>(null);
  const [allImports, setAllImports] = useState<ImportRecord[]>([]);
  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [diffWall, setDiffWall] = useState(false);
  const [loading, setLoading] = useState(true);
  const [disputing, setDisputing] = useState('');
  const [disputedKeys, setDisputedKeys] = useState<Set<string>>(new Set());
  const [disputeNotice, setDisputeNotice] = useState('');
  const [selectedAccounts, setSelectedAccounts] = useState<Set<string>>(new Set());
  const [preparingBulk, setPreparingBulk] = useState(false);
  const [showPositive, setShowPositive] = useState(false);

  const bureauCanonical = (raw: string): string | null => {
    const v = (raw || '').toLowerCase();
    if (v.includes('equifax') || v.includes('efx')) return 'equifax';
    if (v.includes('experian') || v.includes('exp')) return 'experian';
    if (v.includes('transunion') || v.includes('tu') || v.includes('tuc')) return 'transunion';
    return null;
  };

  const disputeVariant = async (field: string, variant: InfoVariant, key: string) => {
    setDisputing(key);
    setDisputeNotice('');
    try {
      const api = getAuthenticatedApi();
      const bureaus = (variant.bureaus || []).map(bureauCanonical).filter((b): b is string => Boolean(b));
      const fieldLabel = field === 'Addresses' ? 'address' : field === 'Names' ? 'name' : field === 'Birth year' ? 'birth year' : 'employer';
      await api('/disputes/items', {
        method: 'POST',
        body: JSON.stringify({
          furnisherName: variant.value,
          itemType: 'personal_info',
          bureaus: bureaus.length ? bureaus : undefined,
          notes: `The consumer reports that the following personal identifying information is inaccurate or outdated as printed: ${fieldLabel} entry "${variant.value}"${bureaus.length ? `, reported by ${bureaus.join(', ')}` : ''}. The consumer's correct current identifying information appears in the letterhead of this letter. Please verify, correct, or delete the inaccurate entry.`,
        }),
      });
      setDisputedKeys((prev) => new Set([...prev, key]));
      setDisputeNotice('Added to your dispute inventory — review it in the workspace.');
    } catch {
      setDisputeNotice('Could not add the item — it may already be in your inventory.');
    } finally {
      setDisputing('');
    }
  };

  type MatrixAccount = NonNullable<NonNullable<typeof data>['accountMatrix']>[number];

  const NEG_RE = /late|past due|collection|charge|derog/i;
  const cellNegative = (cell?: { c?: string | null; p?: string | null } | null) =>
    !!cell && (NEG_RE.test(cell.p || '') || /derog/i.test(cell.c || ''));
  const isNegativeAccount = (a: MatrixAccount) => cellNegative(a.eq) || cellNegative(a.exp) || cellNegative(a.tu);

  const BUREAU_LABELS: [string, 'eq' | 'exp' | 'tu'][] = [['Equifax', 'eq'], ['Experian', 'exp'], ['TransUnion', 'tu']];

  /** Builds the same verbatim mismatch string the server's escalation writes —
   *  the §611 letter parser keys on it to quote the contradiction. */
  const accountMismatchNote = (a: MatrixAccount): string | null => {
    const statuses: string[] = [];
    const conditions: string[] = [];
    for (const [label, key] of BUREAU_LABELS) {
      const cell = a[key];
      if (!cell) continue;
      if (cell.p) statuses.push(`${label} reports "${cell.p}"`);
      if (cell.c) conditions.push(`${label} reports "${cell.c}"`);
    }
    const uniq = (arr: string[]) => new Set(arr.map((x) => x.toUpperCase())).size;
    const hasCurrent = (a.eq?.p || a.exp?.p || a.tu?.p || '').toUpperCase().startsWith('CURRENT') ||
      [a.eq?.p, a.exp?.p, a.tu?.p].some((v) => (v || '').trim().toUpperCase().startsWith('CURRENT'));
    if (statuses.length >= 2 && uniq(statuses.map((x) => x.split('"')[1] || x)) > 1) {
      return `cross-bureau payment status mismatch: ${statuses.join('; ')}`;
    }
    if (conditions.length >= 2 && uniq(conditions.map((x) => x.split('"')[1] || x)) > 1 && conditions.some((x) => NEG_RE.test(x))) {
      return `cross-bureau account condition mismatch: ${conditions.join('; ')}`;
    }
    return null;
  };

  const inferType = (a: MatrixAccount): string => {
    const text = [a.eq, a.exp, a.tu].map((c) => `${c?.p || ''} ${c?.c || ''}`).join(' ').toLowerCase();
    if (text.includes('collection')) return 'collection';
    if (text.includes('charge')) return 'chargeoff';
    if (NEG_RE.test(text)) return 'late_payment';
    return 'other';
  };

  const accountLast4 = (a: MatrixAccount): string | undefined => {
    for (const cell of [a.eq, a.exp, a.tu]) {
      const digits = (cell?.m || '').replace(/\D/g, '');
      if (digits.length >= 2) return digits.slice(-4);
    }
    return undefined;
  };

  /** Create-or-reuse dispute items for the given matrix rows, then hand the
   *  ids to the workspace via sessionStorage and route there — single account
   *  and bulk share this exact path. */
  const prepareLetters = async (accounts: MatrixAccount[]) => {
    setPreparingBulk(true);
    setDisputeNotice('');
    try {
      const api = getAuthenticatedApi();
      const existing = await api<{ id: string; furnisherName: string; accountLast4?: string }[]>('/disputes/items', { method: 'GET' }).catch(() => [] as { id: string; furnisherName: string; accountLast4?: string }[]);
      const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
      const ids: string[] = [];
      for (const a of accounts) {
        const last4 = accountLast4(a);
        const match = (existing || []).find((it) => {
          if (last4 && it.accountLast4) return it.accountLast4 === last4 && norm(it.furnisherName).includes(norm(a.name).slice(0, 8));
          return norm(it.furnisherName) === norm(a.name) || norm(it.furnisherName).includes(norm(a.name)) || norm(a.name).includes(norm(it.furnisherName));
        });
        if (match) {
          ids.push(match.id);
          continue;
        }
        const mismatch = accountMismatchNote(a);
        const bureaus = BUREAU_LABELS.filter(([, k]) => a[k]).map(([l]) => l.toLowerCase());
        const balances = [a.eq?.b, a.exp?.b, a.tu?.b].filter((v): v is number => v != null);
        const created = await api<{ id: string }>('/disputes/items', {
          method: 'POST',
          body: JSON.stringify({
            furnisherName: a.name,
            itemType: inferType(a),
            accountLast4: last4,
            balance: balances.length ? Math.max(...balances) : undefined,
            bureaus: bureaus.length ? bureaus : undefined,
            notes: `Tri-bureau comparison: ${BUREAU_LABELS.map(([l, k]) => `${l} — status ${a[k]?.p || 'not printed'}, condition ${a[k]?.c || 'not printed'}, balance ${a[k]?.b != null ? '$' + a[k]!.b : 'not printed'}`).join('; ')}.${mismatch ? ` ${mismatch.replace(/^cross-bureau /, 'cross-bureau ')}.` : ''}`,
          }),
        });
        if (created?.id) ids.push(created.id);
      }
      if (!ids.length) {
        setDisputeNotice('Those accounts are already in your dispute inventory.');
        return;
      }
      sessionStorage.setItem('sip-preselect', JSON.stringify(ids));
      router.push('/dashboard/disputes');
    } catch {
      setDisputeNotice('Could not prepare the items — try again.');
    } finally {
      setPreparingBulk(false);
    }
  };

  const toggleAccount = (key: string) => setSelectedAccounts((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push('/login');
      return;
    }
    const api = getAuthenticatedApi();
    api<ImportRecord[]>('/report-import', { method: 'GET' })
      .then((rows: ImportRecord[]) => {
        const sorted = (Array.isArray(rows) ? rows : [])
          .filter((r) => (r.tradelines?.length ?? 0) > 0)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setRecord(sorted[0] ?? null);
        setAllImports(sorted);
        api<DiffResult>('/report-import/diff', { method: 'GET' })
          .then(setDiff)
          .catch((err) => { if (isCreditToolsEntitlementRequired(err)) setDiffWall(true); });
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [router]);

  const data = record?.bureauData;
  const mismatchCount = useMemo(() => {
    const pi = data?.personalInfo;
    if (!pi) return 0;
    let count = 0;
    for (const list of [pi.names, pi.birthYear, pi.addresses]) {
      if ((list?.length ?? 0) > 1) count += (list?.length ?? 0) - 1;
    }
    return count;
  }, [data]);

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center bg-zinc-50 dark:bg-black"><p className="text-sm text-zinc-500">Loading your report…</p></div>;
  }

  if (!record || !data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-black dark:text-white">Tri-bureau report view</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          {record
            ? 'This import was parsed before bureau-level extraction existed. Re-import the same PDF to unlock scores, per-bureau comparisons, and mismatch detection.'
            : 'Import a credit report to see your scores and per-bureau comparison.'}
        </p>
        <Link href="/report-import" className="mt-6 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
          Import a report →
        </Link>
      </div>
    );
  }

  const scores = data.scores;
  const pi = data.personalInfo;

  return (
    <div className="min-h-screen bg-zinc-50 pb-16 dark:bg-black">
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/dashboard/disputes" className="text-sm text-blue-600 hover:underline dark:text-blue-400">← Back to dispute workspace</Link>
            <h1 className="mt-2 text-2xl font-bold text-black dark:text-white">Your credit report</h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {scores?.model || 'Credit scores'} · report date {scores?.asOf || new Date(record.createdAt).toLocaleDateString()}
              {mismatchCount > 0 ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">{mismatchCount} cross-bureau mismatch{mismatchCount === 1 ? '' : 'es'} found</span> : null}
            </p>
          </div>
          <Link href="/report-import" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-300">Import a fresher report →</Link>
        </div>

        {/* Extraction health — never let a silent failure look like missing data */}
        {(() => {
          const meta = (record?.bureauData as { _meta?: ExtractionMeta } | undefined)?._meta;
          const hasScores = !!(record?.bureauData?.scores?.equifax || record?.bureauData?.scores?.experian || record?.bureauData?.scores?.transunion);
          const hasMatrix = Array.isArray((record?.bureauData as { accountMatrix?: unknown[] } | undefined)?.accountMatrix);
          if (!record) return null;
          if (!meta) {
            return (
              <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                This import predates bureau-level extraction — scores, the personal-info comparison, and the account matrix are unavailable for it. <a href="/report-import" className="font-semibold underline">Re-import your PDF</a> to unlock them.
              </div>
            );
          }
          const failures: string[] = [];
          if (meta.pass2 && meta.pass2 !== 'ok') failures.push(`bureau details (${meta.pass2.startsWith('failed') ? 'extraction error' : 'empty result'})`);
          if (meta.pass3 && !meta.pass3.startsWith('ok')) failures.push(`account matrix (${meta.pass3.startsWith('failed') ? 'extraction error' : 'empty result'})`);
          if (meta.pass2 === 'ok' && meta.pass3?.startsWith('ok') && !hasScores && !hasMatrix) {
            failures.push('the extractor ran but found no bureau-level fields in this PDF — it may not be a tri-merge report');
          }
          if (!failures.length) return null;
          return (
            <div className="mb-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
              <span className="font-semibold">Partial extraction:</span> {failures.join('; ')}. Your tradelines imported fine — this only affects the comparison views. {meta.pass2?.startsWith('failed') || meta.pass3?.startsWith('failed') ? 'Extraction errors are usually temporary capacity on the free analysis tier — ' : ''}<a href="/report-import" className="font-semibold underline">re-import the PDF</a> to retry.
            </div>
          );
        })()}

        {/* Score trend — points accumulate with each re-import */}
        {(() => {
          // Collapse same-day re-imports to one point each — multiple imports
          // of the same report draw flat-line noise and repeated x labels.
          const byDay = new Map<string, { at: Date; eq: number | null; exp: number | null; tu: number | null }>();
          for (const r of allImports) {
            const at = new Date(r.createdAt);
            const day = at.toISOString().slice(0, 10);
            const eq = r.bureauData?.scores?.equifax ?? null;
            const exp = r.bureauData?.scores?.experian ?? null;
            const tu = r.bureauData?.scores?.transunion ?? null;
            if (eq == null && exp == null && tu == null) continue;
            const prev = byDay.get(day);
            // Later same-day import wins per-field, but keep any score the
            // earlier import captured and the later one missed.
            byDay.set(day, {
              at,
              eq: eq ?? prev?.eq ?? null,
              exp: exp ?? prev?.exp ?? null,
              tu: tu ?? prev?.tu ?? null,
            });
          }
          const points = [...byDay.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
          if (points.length === 0) return null;
          if (points.length === 1) {
            return (
              <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
                Score trend starts here — re-import a fresh report in 30 days to plot movement. Deletions and balance paydowns are what move these lines.
              </div>
            );
          }
          const allScores = points.flatMap((p) => [p.eq, p.exp, p.tu].filter((v): v is number => v != null));
          const lo = Math.min(...allScores) - 10;
          const hi = Math.max(...allScores) + 10;
          const W = 600;
          const H = 140;
          const x = (i: number) => 40 + (i * (W - 60)) / Math.max(1, points.length - 1);
          const y = (v: number) => H - 14 - ((v - lo) / Math.max(1, hi - lo)) * (H - 34);
          const series = [
            { key: 'eq' as const, color: '#dc2626', label: 'EQUIFAX' },
            { key: 'exp' as const, color: '#2563eb', label: 'EXPERIAN' },
            { key: 'tu' as const, color: '#9333ea', label: 'TRANSUNION' },
          ];
          return (
            <section className="mb-8 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="font-semibold text-black dark:text-white">Score trend</h2>
              <div className="mt-3 overflow-x-auto">
                <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[480px]">
                  {series.map((sr) => {
                    const pts = points.map((p, i) => ({ i, v: p[sr.key] })).filter((p): p is { i: number; v: number } => p.v != null);
                    if (!pts.length) return null;
                    const d = pts.map((p, j) => `${j === 0 ? 'M' : 'L'} ${x(p.i)} ${y(p.v)}`).join(' ');
                    return (
                      <g key={sr.key}>
                        <path d={d} fill="none" stroke={sr.color} strokeWidth="2.5" strokeLinejoin="round" />
                        {pts.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r="4" fill={sr.color} />)}
                        {pts.map((p) => <text key={`t${p.i}`} x={x(p.i)} y={y(p.v) - 8} textAnchor="middle" fontSize="9" fontWeight="700" fill={sr.color}>{p.v}</text>)}
                      </g>
                    );
                  })}
                  {points.map((p, i) => (
                    <text key={i} x={x(i)} y={H - 2} textAnchor="middle" fontSize="8" className="fill-zinc-400">{p.at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</text>
                  ))}
                </svg>
              </div>
              <div className="mt-2 flex gap-4 text-[11px] font-semibold">
                <span className="text-red-600">— Equifax</span><span className="text-blue-600">— Experian</span><span className="text-purple-600">— TransUnion</span>
              </div>
            </section>
          );
        })()}

        {/* What changed — the rescan diff */}
        {diffWall ? (
          <div className="mt-8">
            <h2 className="mb-3 font-semibold text-black dark:text-white">What changed since your last import</h2>
            <DisputeProUpsell reason="Progress tracking across reports is a credit-powered feature." compact />
          </div>
        ) : null}
        {diff?.available ? (
          <section className="mb-8 rounded-xl border-2 border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
            <h2 className="font-semibold text-black dark:text-white">What changed since {diff.previousImportAt ? new Date(diff.previousImportAt).toLocaleDateString() : 'your last import'}</h2>
            {diff.scoreDelta && Object.values(diff.scoreDelta).some((d) => d.delta !== 0) ? (
              <div className="mt-3 flex flex-wrap gap-3">
                {Object.entries(diff.scoreDelta).filter(([, d]) => d.delta !== 0).map(([bureau, d]) => (
                  <span key={bureau} className={`rounded-full px-3 py-1.5 text-sm font-bold ${d.delta > 0 ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'}`}>
                    {bureau.charAt(0).toUpperCase() + bureau.slice(1)}: {d.before} → {d.after} ({d.delta > 0 ? '+' : ''}{d.delta})
                  </span>
                ))}
              </div>
            ) : null}
            {diff.removed?.length ? (
              <div className="mt-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-green-700 dark:text-green-400">No longer reporting ({diff.removed.length}) — verify these are deletions, not re-reporting gaps</h3>
                <div className="mt-2 space-y-1.5">
                  {diff.removed.map((t, i) => (
                    <p key={i} className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900 dark:bg-green-950/40 dark:text-green-200">✓ {t.creditor} — {t.status || 'previously reported'}{t.balance ? `, was ${money(t.balance)}` : ''}</p>
                  ))}
                </div>
              </div>
            ) : null}
            {diff.added?.length ? (
              <div className="mt-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-400">New on your report ({diff.added.length}) — check these first; new collections are time-sensitive</h3>
                <div className="mt-2 space-y-1.5">
                  {diff.added.map((t, i) => (
                    <p key={i} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-900 dark:bg-red-950/40 dark:text-red-200">⚠ {t.creditor} — {t.status || 'status not printed'}{t.balance ? `, ${money(t.balance)}` : ''}</p>
                  ))}
                </div>
              </div>
            ) : null}
            {diff.changed?.length ? (() => {
              // Re-imports of the same report contain the same account twice
              // under name variants — dedupe identical creditor+change rows so
              // the diff doesn't list the same update twice.
              const seen = new Set<string>();
              const rows = diff.changed.filter((c) => {
                const sig = `${c.creditor}|${c.changes.map((ch) => `${ch.field}:${ch.before}->${ch.after}`).join(',')}`;
                if (seen.has(sig)) return false;
                seen.add(sig);
                return true;
              });
              if (!rows.length) return null;
              return (
                <div className="mt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">Updated tradelines ({rows.length})</h3>
                  <div className="mt-2 space-y-1.5">
                    {rows.map((c, i) => (
                      <div key={i} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                        <span className="font-medium">{c.creditor}</span>
                        {c.changes.map((ch, j) => (
                          <span key={j} className="ml-2 text-xs">{ch.field.replace(/([A-Z])/g, ' $1').toLowerCase()}: {ch.before ?? '—'} → <span className="font-bold">{ch.after ?? '—'}</span></span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })() : null}
            {!diff.added?.length && !diff.removed?.length && !diff.changed?.length ? (
              <p className="mt-3 text-sm text-zinc-500">No tradeline changes detected between these two imports.</p>
            ) : null}
          </section>
        ) : null}

        {/* Per-bureau cards — MFSN-style: gauge on top, stat cards, positive/negative counts */}
        {scores || data.bureauSummaries ? (
          <section className="mb-8 grid gap-4 lg:grid-cols-3">
            {BUREAUS.map((bureau) => {
              const bk = bureau.key as 'equifax' | 'experian' | 'transunion';
              const mk = ({ equifax: 'eq', experian: 'exp', transunion: 'tu' } as const)[bk];
              const score = scores?.[bk];
              const sum = data.bureauSummaries?.[bk];
              // The summary extraction sometimes misses positive/negative
              // counts even when the per-account matrix captured every
              // payment status — derive them so the cards never show dashes
              // for numbers we actually have.
              let posCount = sum?.positiveAccounts ?? null;
              let negCount = sum?.negativeAccounts ?? null;
              if ((posCount == null || negCount == null) && data.accountMatrix?.length) {
                let neg = 0;
                let pos = 0;
                for (const a of data.accountMatrix) {
                  const cell = a[mk];
                  if (!cell) continue;
                  if (cellNegative(cell)) neg += 1; else pos += 1;
                }
                if (negCount == null) negCount = neg;
                if (posCount == null) posCount = pos;
              }
              const ageY = sum?.averageAgeYears;
              const ageFmt = ageY == null ? '—' : `${Math.floor(ageY)}y ${Math.round((ageY - Math.floor(ageY)) * 12)}m`;
              // Prefer utilization computed from limit − available over the
              // extractor's figure — the printed number is occasionally
              // mis-captured, and the inputs are right on the card.
              const utilPct = (sum?.totalCreditLimit != null && sum?.availableCredit != null && sum.totalCreditLimit > 0)
                ? Math.round(((sum.totalCreditLimit - sum.availableCredit) / sum.totalCreditLimit) * 100)
                : sum?.utilizationPct ?? null;
              const stats: { label: string; value: string | number; alert?: boolean }[] = [
                { label: 'Total Accounts', value: sum?.totalAccounts ?? '—' },
                { label: 'Total Credit Limit', value: sum?.totalCreditLimit != null ? money(sum.totalCreditLimit) : '—' },
                { label: 'Available Credit', value: sum?.availableCredit != null ? money(sum.availableCredit) : '—' },
                { label: 'Credit Utilization', value: utilPct != null ? `${utilPct}%` : '—', alert: (utilPct ?? 0) > 30 },
                { label: 'Inquiries', value: sum?.inquiryCount ?? '—' },
                { label: 'Public Records', value: sum?.publicRecords ?? '—', alert: (sum?.publicRecords ?? 0) > 0 },
                { label: 'Average Age of Accounts', value: ageFmt },
              ];
              return (
                <div key={bureau.key} className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                  <div className={`border-b border-zinc-100 px-4 py-2.5 dark:border-zinc-800`}>
                    <h2 className={`text-center text-sm font-black uppercase tracking-widest ${bureau.color}`}>{bureau.label}</h2>
                  </div>
                  <div className="px-4 pt-4 text-center">
                    <div className="flex justify-center"><ScoreGauge score={score ?? null} /></div>
                    <p className="mt-1 text-xs text-zinc-400">As of {scores?.asOf || 'report date'}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-4">
                    {stats.map((stat) => (
                      <div key={stat.label} className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-center dark:border-zinc-800 dark:bg-zinc-950/50">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{stat.label}</p>
                        <p className={`mt-0.5 text-sm font-bold ${stat.alert ? 'text-red-600 dark:text-red-400' : 'text-zinc-800 dark:text-zinc-100'}`}>{stat.value}</p>
                      </div>
                    ))}
                    <div className="col-span-2 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-center dark:border-emerald-900/50 dark:bg-emerald-950/30">
                        <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{posCount ?? '—'}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Positive Accounts</p>
                      </div>
                      <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-center dark:border-red-900/50 dark:bg-red-950/30">
                        <p className="text-2xl font-black text-red-600 dark:text-red-400">{negCount ?? '—'}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">Negative Accounts</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {(() => {
              const utils = BUREAUS.map((b) => data.bureauSummaries?.[b.key as 'equifax']?.utilizationPct).filter((v): v is number => v != null);
              const maxUtil = utils.length ? Math.max(...utils) : 0;
              return maxUtil > 30 ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 lg:col-span-3">
                  Utilization above 30% drags scores even with perfect payment history. This is factual — paying balances down (not disputing) is what moves it.
                </p>
              ) : null;
            })()}
          </section>
        ) : null}

        {/* Personal information comparison — the dispute ammunition table */}
        {pi ? (
          <section className="mb-8 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4">
              <h2 className="font-semibold text-black dark:text-white">Personal information — as each bureau reports it</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Differences between bureaus are highlighted. Wrong or outdated personal information is independently disputable — and mismatched identity data is how mixed files and mis-matched accounts happen.
              </p>
            </div>
            {([
              ['Names', pi.names],
              ['Birth year', pi.birthYear],
              ['Addresses', pi.addresses],
              ['Employers', pi.employers],
            ] as const).map(([label, list]) =>
              list?.length ? (
                <div key={label} className="mb-4">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500">{label}</h3>
                  <div className="space-y-2">
                    {list.map((variant, i) => {
                      const coverage = BUREAUS.filter((b) => variant.bureaus?.map((x) => x.toLowerCase()).some((x) => x.includes(b.key))).length;
                      // The actionable signal is partial coverage — a variant
                      // only some bureaus carry. A variant all three carry is
                      // just on file, so it stays neutral instead of crying
                      // amber like everything else.
                      const partial = coverage > 0 && coverage < 3;
                      const missing = BUREAUS.filter((b) => !variant.bureaus?.map((x) => x.toLowerCase()).some((x) => x.includes(b.key)));
                      return (
                        <div key={i} className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm ${partial ? 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30' : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-transparent'}`}>
                          <span className="min-w-0 flex-1 font-medium text-zinc-800 dark:text-zinc-200">{variant.value}</span>
                          {variant.updated ? <span className="text-xs text-zinc-400">updated {variant.updated}</span> : null}
                          <span className="flex gap-1">
                            {BUREAUS.map((b) => {
                              const has = variant.bureaus?.map((x) => x.toLowerCase()).some((x) => x.includes(b.key));
                              return <span key={b.key} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${has ? b.chip : 'bg-zinc-100 text-zinc-400 line-through dark:bg-zinc-800 dark:text-zinc-600'}`}>{b.label.slice(0, 3).toUpperCase()}</span>;
                            })}
                          </span>
                          {partial ? <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-800 dark:text-amber-100">ONLY ON {coverage} OF 3</span> : null}
                          {missing.length === 0 ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700 dark:bg-green-950 dark:text-green-300">ALL 3 BUREAUS</span> : null}
                          {disputedKeys.has(`${label}-${i}`) ? (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">IN DISPUTE INVENTORY ✓</span>
                          ) : (
                            <button
                              onClick={() => void disputeVariant(label, variant, `${label}-${i}`)}
                              disabled={disputing === `${label}-${i}`}
                              className="rounded-full border border-red-300 px-2.5 py-0.5 text-[10px] font-bold text-red-600 transition hover:bg-red-600 hover:text-white disabled:opacity-50 dark:border-red-800 dark:text-red-400"
                            >
                              {disputing === `${label}-${i}` ? 'Adding…' : 'Dispute this'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null,
            )}
            {pi.ssnMasked ? <p className="text-xs text-zinc-500">SSN as reported: {pi.ssnMasked}</p> : null}
            {disputeNotice ? (
              <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
                {disputeNotice} <Link href="/dashboard/disputes" className="underline">Open workspace →</Link>
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Accounts — MFSN-style per-bureau comparison with dispute actions.
            Negative first: those rows are the dispute surface. */}
        {data.accountMatrix?.length ? (() => {
          const negative = data.accountMatrix.filter((a) => isNegativeAccount(a));
          const positive = data.accountMatrix.filter((a) => !isNegativeAccount(a));
          const keyOf = (a: (typeof data.accountMatrix)[number], idx: number) => `${a.name}::${idx}`;

          const renderAccount = (account: (typeof data.accountMatrix)[number], idx: number, interactive: boolean) => {
            const key = keyOf(account, idx);
            const selected = selectedAccounts.has(key);
            const mismatch = accountMismatchNote(account);
            const cells = [account.eq, account.exp, account.tu];
            const statuses = cells.map((c) => (c?.p || '').trim().toUpperCase()).filter(Boolean);
            const statusMismatch = new Set(statuses).size > 1;
            const conditions = cells.map((c) => (c?.c || '').trim().toUpperCase()).filter(Boolean);
            const condMismatch = new Set(conditions).size > 1;
            const row = (label: string, render: (cell: NonNullable<(typeof cells)[number]>, j: number) => React.ReactNode, mismatchRow: boolean) => (
              <tr className="border-t border-zinc-100 dark:border-zinc-800">
                <td className="bg-zinc-50 px-3 py-1.5 text-[11px] font-semibold text-zinc-500 dark:bg-zinc-950/60 dark:text-zinc-400">{label}</td>
                {cells.map((cell, j) => (
                  <td key={j} className={`px-3 py-1.5 text-center text-xs ${mismatchRow ? 'bg-amber-50 dark:bg-amber-950/20' : ''}`}>
                    {cell ? render(cell, j) : <span className="font-bold text-zinc-300 dark:text-zinc-600">--</span>}
                  </td>
                ))}
              </tr>
            );
            return (
              <div key={key} className={`border-b border-zinc-200 last:border-b-0 dark:border-zinc-800 ${interactive && selected ? 'bg-blue-50/60 dark:bg-blue-950/20' : ''}`}>
                <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                  {interactive ? (
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleAccount(key)}
                      aria-label={`Select ${account.name} for letter preparation`}
                      className="h-4 w-4 cursor-pointer accent-blue-600"
                    />
                  ) : null}
                  <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-zinc-900 dark:text-white">{account.name}</h3>
                  {mismatch ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">bureaus disagree</span>
                  ) : null}
                  {interactive ? (
                    <button
                      onClick={() => prepareLetters([account])}
                      disabled={preparingBulk}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                    >
                      Dispute this →
                    </button>
                  ) : null}
                </div>
                {mismatch ? (
                  <p className="mx-3 mb-2 rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    ⚠ {mismatch.replace(/^cross-bureau /, '')} — both cannot be accurate; that is factual-dispute grounds.
                  </p>
                ) : null}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] table-fixed">
                    <colgroup><col className="w-28" /><col /><col /><col /></colgroup>
                    <thead>
                      <tr>
                        <th className="bg-zinc-50 px-3 py-1 dark:bg-zinc-950/60" />
                        {BUREAUS.map((b) => <th key={b.key} className={`bg-zinc-50 px-3 py-1 text-center text-[11px] font-bold dark:bg-zinc-950/60 ${b.color}`}>{b.label}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {row('Account ID', (cell) => <span className="text-zinc-600 dark:text-zinc-300">{cell.m || '—'}</span>, false)}
                      {row('Payment Status', (cell) => (
                        <span className={`font-bold ${NEG_RE.test(cell.p || '') ? 'text-red-600 dark:text-red-400' : 'text-zinc-700 dark:text-zinc-300'}`}>{cell.p || '—'}</span>
                      ), statusMismatch)}
                      {row('Condition', (cell) => (
                        <span className={`font-semibold ${/derog/i.test(cell.c || '') ? 'text-red-600 dark:text-red-400' : 'text-zinc-600 dark:text-zinc-400'}`}>{cell.c || '—'}</span>
                      ), condMismatch)}
                      {row('Balance', (cell) => <span className="text-zinc-700 dark:text-zinc-300">{cell.b != null ? money(cell.b) : '—'}</span>, false)}
                      {row('Reported As', (cell) => <span className="text-zinc-500 dark:text-zinc-400">{cell.n || '—'}</span>, false)}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          };

          const selectedList = data.accountMatrix.filter((a, i) => selectedAccounts.has(keyOf(a, i)));
          return (
            <section className="mb-8">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-black dark:text-white">Accounts across bureaus</h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Click <span className="font-semibold text-red-600">Dispute this</span> on any negative account for one letter, or check several and prepare a bulk packet. Amber rows mean the bureaus disagree — that disagreement is your leverage.
                  </p>
                </div>
              </div>

              {/* Negative accounts — the dispute surface */}
              <div className="rounded-xl border-2 border-red-200 bg-white shadow-sm dark:border-red-900/50 dark:bg-zinc-900">
                <div className="flex items-center gap-2 border-b border-red-100 bg-red-50 px-4 py-2.5 dark:border-red-900/40 dark:bg-red-950/30">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
                  <h3 className="font-bold text-red-900 dark:text-red-200">Negative accounts ({negative.length})</h3>
                  <span className="text-xs text-red-700/70 dark:text-red-300/60">these are what hurt you — every one is disputable</span>
                </div>
                {negative.length ? negative.map((a) => renderAccount(a, data.accountMatrix!.indexOf(a), true)) : (
                  <p className="p-4 text-sm text-zinc-500">No negative accounts detected in the comparison data.</p>
                )}
              </div>

              {/* Positive accounts — collapsed by default, they are not the work */}
              <div className="mt-4 rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                <button onClick={() => setShowPositive(!showPositive)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <h3 className="flex-1 font-bold text-zinc-800 dark:text-zinc-200">Positive &amp; other accounts ({positive.length})</h3>
                  <svg className={`h-4 w-4 text-zinc-400 transition-transform ${showPositive ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                </button>
                {showPositive ? positive.map((a) => renderAccount(a, data.accountMatrix!.indexOf(a), false)) : null}
              </div>

              {/* Sticky bulk action bar */}
              {selectedList.length ? (
                <div className="sticky bottom-4 z-20 mt-4 flex items-center gap-3 rounded-xl border border-blue-300 bg-white px-4 py-3 shadow-lg dark:border-blue-700 dark:bg-zinc-900">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                    {selectedList.length} selected: {selectedList.map((a) => a.name).slice(0, 3).join(', ')}{selectedList.length > 3 ? ` +${selectedList.length - 3} more` : ''}
                  </p>
                  <button onClick={() => setSelectedAccounts(new Set())} className="text-xs font-medium text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">Clear</button>
                  <button
                    onClick={() => prepareLetters(selectedList)}
                    disabled={preparingBulk}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    {preparingBulk ? 'Preparing…' : `Prepare letters (${selectedList.length}) →`}
                  </button>
                </div>
              ) : null}
            </section>
          );
        })() : null}

        {/* Inquiries */}
        {data.inquiries?.length ? (
          <section className="mb-8 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-semibold text-black dark:text-white">Hard inquiries ({data.inquiries.length})</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Only dispute an inquiry if you did not authorize it — disputing legitimate applications is the fastest way to get a dispute flagged frivolous.</p>
            <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
              {data.inquiries.map((inq, i) => (
                <div key={i} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 font-medium text-zinc-800 dark:text-zinc-200">{inq.creditor}</span>
                  <span className="text-xs text-zinc-500">{inq.date || 'date not printed'}</span>
                  {inq.bureau ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">{inq.bureau}</span> : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <p className="text-xs leading-5 text-zinc-400">
          Extraction is automated — verify every figure against the original report before relying on it in a dispute letter. Scores shown are as printed on the imported report; Settle In Peace does not calculate or guarantee score movements.
        </p>
      </div>
    </div>
  );
}

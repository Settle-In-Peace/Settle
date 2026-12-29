'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';
import { getAuthenticatedApi } from '@/lib/api';
import { EmailVerificationPrompt } from '@/components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequired } from '@/lib/emailVerification';
import { isCreditToolsEntitlementRequired } from '@/lib/creditToolsGate';
import DisputeProUpsell from '@/components/DisputeProUpsell';

interface Tradeline {
  creditor: string;
  accountType: string;
  balance: number | null;
  originalAmount: number | null;
  status: string | null;
  paymentStatus: string | null;
  accountNumberMasked: string | null;
  dateOpened: string | null;
  lastPaymentDate: string | null;
  monthlyPayment: number | null;
}

type Stage =
  | { step: 'upload' }
  | { step: 'extracting' }
  | { step: 'parsing' }
  | { step: 'review'; importId: string; bureau: string; tradelines: Tradeline[]; selected: boolean[] }
  | { step: 'done'; created: number; skipped: string[]; importId: string };

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  // Self-hosted worker: the site CSP is script-src 'self' — a CDN worker
  // (unpkg) is blocked and the blob: fallback is blocked too, so pdfjs
  // could never start a worker in production. /pdf.worker.min.mjs is a
  // verbatim copy of pdfjs-dist/build/pdf.worker.min.mjs in public/ —
  // MUST be re-copied if the pdfjs-dist dependency is upgraded.
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const parts: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    parts.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
  }
  return parts.join('\n');
}

/**
 * Cross-sell into the credit-monitoring enrollment flow. The button must
 * route through /dashboard/credit/enroll — NEVER directly to the vendor
 * checkout — because hosted-start is what creates the enrollment row and
 * attaches subid attribution; a direct vendor link makes the conversion
 * untrackable and impossible to reconcile. (Previously this linked raw
 * MFSN-labeled copy at an IdentityIQ URL with no subid — both wrong.)
 */
function MonitorCard({ headline, sub }: { headline: string; sub: string }) {
  return (
    <div className="mt-5 rounded-xl border border-blue-800/50 bg-blue-950/20 p-5">
      <p className="font-semibold text-slate-100">{headline}</p>
      <p className="mt-1 text-sm text-slate-400">{sub}</p>
      <Link
        href="/dashboard/credit/enroll"
        className="mt-3 inline-block rounded-lg bg-blue-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-400"
      >
        Start monitoring enrollment →
      </Link>
      <p className="mt-2 text-[11px] leading-snug text-slate-500">
        Membership is provided and billed by our credit bureau partner, IdentityIQ — pricing and trial
        terms are shown on their secure checkout, separate from Settle In Peace.
        Disclosure: Settle In Peace is an affiliate and may earn a commission if you enroll — at no cost to you.
      </p>
    </div>
  );
}

export default function ReportImport() {
  const [token, setToken] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>({ step: 'upload' });
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [proWall, setProWall] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [resumable, setResumable] = useState<{ id: string; bureau: string; createdAt: string; count: number } | null>(null);

  useEffect(() => {
    const t = getToken();
    setToken(t);
    if (!t) return;
    (async () => {
      try {
        const api = getAuthenticatedApi();
        const rows = await api<{ id: string; bureau: string; status: string; createdAt: string; tradelines?: unknown[] }[]>(
          '/report-import', { method: 'GET' },
        );
        const cutoff = Date.now() - 48 * 3_600_000;
        const candidate = (Array.isArray(rows) ? rows : []).find(
          (r) => r.status === 'parsed' && (r.tradelines?.length ?? 0) > 0 && new Date(r.createdAt).getTime() > cutoff,
        );
        if (candidate) {
          setResumable({ id: candidate.id, bureau: candidate.bureau, createdAt: candidate.createdAt, count: candidate.tradelines?.length ?? 0 });
        }
      } catch { /* resume is an enhancement — never block the upload flow */ }
    })();
  }, []);

  // Browser default for a dropped file anywhere outside the zone is to
  // navigate away and open it — which looks exactly like "drop is broken"
  // and destroys the page state. Suppress it globally while this page is up.
  useEffect(() => {
    const prevent = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);


  if (!token) {
    return (
      <div className="mt-10 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8 text-center">
        <p className="text-slate-200">Sign in first — your imported accounts save to your debt tracking.</p>
        <Link href="/login?next=/report-import" className="mt-4 inline-block rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400">
          Sign in / create account
        </Link>
      </div>
    );
  }

  // Stage transitions swap content of wildly different heights — without this
  // the browser keeps the review-list scroll depth and the short confirmation
  // screen renders already scrolled past its own headline.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [stage.step]);

  async function resumeReview() {
    if (!resumable) return;
    setError('');
    try {
      const api = getAuthenticatedApi();
      const rec = await api<{ id: string; bureau: string; tradelines: Tradeline[] }>(
        `/report-import/${resumable.id}`, { method: 'GET' },
      );
      setResumable(null);
      setStage({
        step: 'review',
        importId: rec.id,
        bureau: rec.bureau,
        tradelines: rec.tradelines,
        selected: rec.tradelines.map(() => true),
      });
    } catch {
      setError('Could not reload that review — upload the PDF again.');
    }
  }

  async function handleFile(file: File) {
    setError('');
    setVerificationRequired(false);
    setProWall(false);
    setStage({ step: 'extracting' });
    try {
      const text = await extractPdfText(file);
      if (text.trim().length < 200) {
        throw new Error('Almost no text came out of that PDF — it may be a scanned image. Try downloading the report again as a PDF, or a different bureau.');
      }
      setStage({ step: 'parsing' });
      // Authenticated API wrapper — raw fetch with the bare token 401s after
      // the 1h access-token expiry even though the session is still valid
      // (refresh token lives 7d). The wrapper refreshes transparently.
      const data = await getAuthenticatedApi()<{
        id: string;
        bureau: string;
        tradelines: Tradeline[];
      }>('/report-import/parse', {
        method: 'POST',
        body: JSON.stringify({ text }),
        // LLM extraction of a large report can run a minute-plus — far past
        // the SDK's 25s default. The server now answers after the tradeline
        // pass and enriches metadata in the background, but keep headroom.
        timeout: 180_000,
      } as never);
      setStage({
        step: 'review',
        importId: data.id,
        bureau: data.bureau,
        tradelines: data.tradelines,
        selected: data.tradelines.map(() => true),
      });
    } catch (err) {
      if (isEmailVerificationRequired(err)) {
        announceEmailVerificationRequired();
        setVerificationRequired(true);
        setError('');
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong');
      }
      setStage({ step: 'upload' });
    }
  }

  async function confirm() {
    if (stage.step !== 'review') return;
    setError('');
    setVerificationRequired(false);
    const chosen = stage.tradelines.filter((_, i) => stage.selected[i]);
    try {
      const data = await getAuthenticatedApi()<{ created: number; skipped: string[] }>(
        `/report-import/${stage.importId}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({
            tradelines: chosen.map((t) => ({
              creditor: t.creditor,
              accountType: t.accountType,
              balance: t.balance,
              originalAmount: t.originalAmount,
              status: t.status,
              accountNumberMasked: t.accountNumberMasked,
            })),
          }),
        },
      );
      setStage({ step: 'done', created: data.created, skipped: data.skipped, importId: stage.importId });
    } catch (err) {
      if (isCreditToolsEntitlementRequired(err)) {
        // The 403 IS the upsell — render the two-path wall, never a bare
        // error string. The user keeps their parsed review behind it: after
        // subscribing/enrolling they return and confirm succeeds.
        setProWall(true);
        setError('');
      } else if (isEmailVerificationRequired(err)) {
        announceEmailVerificationRequired();
        setVerificationRequired(true);
        setError('');
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong');
      }
    }
  }

  if (stage.step === 'done') {
    return (
      <div className="mt-10 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8">
        <h2 className="text-2xl font-semibold text-emerald-300">Your report is in — {stage.created + stage.skipped.length} account{stage.created + stage.skipped.length === 1 ? '' : 's'} tracked.</h2>
        <p className="mt-2 text-sm text-slate-300">
          {stage.created > 0
            ? `${stage.created} newly added${stage.skipped.length ? `, ${stage.skipped.length} already tracked — balances refreshed` : ''}.`
            : 'Every account was already in your tracker — balances and statuses are now refreshed to this report.'}
        </p>
        {stage.skipped.length > 0 && (
          <details className="mt-2 text-sm text-slate-400">
            <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-300">Show the {stage.skipped.length} refreshed accounts</summary>
            <p className="mt-1.5 leading-6">{stage.skipped.join(', ')}</p>
          </details>
        )}
        <p className="mt-4 text-slate-200">Next move: let SI scan your report for items you may choose to dispute — it analyzes every account, balance, date, and furnisher you just imported.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={`/dashboard/disputes?import=${stage.importId}`} className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400">Scan my report for disputable items →</Link>
          <Link href="/debts" className="rounded-lg border border-slate-700 px-6 py-3 font-semibold text-slate-200 hover:border-slate-500">View my debts</Link>
          <Link href="/relief-options" className="rounded-lg border border-slate-700 px-6 py-3 font-semibold text-slate-200 hover:border-slate-500">Relief options</Link>
        </div>
        <MonitorCard
          headline="Keep watching automatically"
          sub="New collections and balance changes hit your credit report before you'd catch them in another PDF. Monitor all 3 bureaus through our partner."
        />
      </div>
    );
  }

  if (stage.step === 'review') {
    return (
      <div className="mt-10 rounded-xl border border-slate-800 bg-slate-900/60 p-8">
        <h2 className="text-2xl font-semibold">Review what we found <span className="text-sm font-normal text-slate-400">({stage.bureau} report)</span></h2>
        <p className="mt-2 text-sm text-slate-400">
          Uncheck anything that isn&apos;t a real debt — only what you confirm gets saved. Balances are as-reported and may be slightly stale.
        </p>
        <ul className="mt-5 space-y-3">
          {stage.tradelines.map((t, i) => (
            <li key={i} className={`flex items-start gap-4 rounded-xl border px-5 py-4 ${stage.selected[i] ? 'border-slate-700 bg-slate-900' : 'border-slate-800 bg-slate-900/40 opacity-50'}`}>
              <input
                type="checkbox"
                checked={stage.selected[i]}
                onChange={(e) => {
                  const next = [...stage.selected];
                  next[i] = e.target.checked;
                  setStage({ ...stage, selected: next });
                }}
                className="mt-1"
              />
              <div className="flex-1">
                <p className="font-medium text-slate-100">{t.creditor}</p>
                <p className="text-xs text-slate-500">
                  {t.accountType}
                  {t.status ? ` · ${t.status}` : ''}
                  {t.paymentStatus ? ` · ${t.paymentStatus}` : ''}
                  {t.accountNumberMasked ? ` · ${t.accountNumberMasked}` : ''}
                </p>
              </div>
              <p className="font-semibold text-slate-100">
                {t.balance != null ? `$${t.balance.toLocaleString()}` : '—'}
              </p>
            </li>
          ))}
        </ul>
        {proWall && (
          <div className="mt-5">
            <p className="mb-3 text-sm font-medium text-slate-200">
              Your review is ready — importing debts into tracking, analysis, and dispute tooling is a credit-powered feature. Pick how you want to unlock it:
            </p>
            <DisputeProUpsell compact />
          </div>
        )}
        {verificationRequired && <div className="mt-4"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div>}
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-6 flex gap-3">
          <button onClick={confirm} className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400">
            Add {stage.selected.filter(Boolean).length} selected to my debts
          </button>
          <button onClick={() => setStage({ step: 'upload' })} className="rounded-lg border border-slate-700 px-6 py-3 font-semibold text-slate-200 hover:border-slate-500">
            Start over
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-10 rounded-xl border border-slate-800 bg-slate-900/60 p-8">
      {stage.step === 'upload' ? (
        <>
          {resumable && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-700/60 bg-emerald-950/30 px-5 py-4">
              <div>
                <p className="font-semibold text-slate-100">You have a review in progress</p>
                <p className="mt-0.5 text-sm text-slate-400">
                  {resumable.count} account{resumable.count === 1 ? '' : 's'} found in your {resumable.bureau} report{' '}
                  {new Date(resumable.createdAt).toLocaleDateString()} — pick up where you left off.
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={resumeReview} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400">
                  Resume review →
                </button>
                <button onClick={() => setResumable(null)} className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-slate-500">
                  Dismiss
                </button>
              </div>
            </div>
          )}
          <label
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors ${
              dragOver
                ? 'border-emerald-400 bg-emerald-950/30'
                : 'border-slate-700 hover:border-emerald-600'
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(true);
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(false);
              const f = e.dataTransfer?.files?.[0];
              if (!f) return;
              if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
                setError('That file is not a PDF — drop the credit-report PDF you downloaded from the bureau.');
                return;
              }
              void handleFile(f);
            }}
          >
            <span className="text-lg font-semibold text-slate-100">
              {dragOver ? 'Drop it — reading happens right here in your browser' : 'Drop your credit-report PDF here'}
            </span>
            <span className="mt-1 text-sm text-slate-400">or click to choose — Equifax, Experian, or TransUnion</span>
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
              }}
            />
          </label>
          {verificationRequired && <div className="mt-4"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div>}
          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
          <p className="mt-4 text-xs text-slate-500">
            Don&apos;t have the PDF yet? Get it free at{' '}
            <a href="https://www.annualcreditreport.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline">annualcreditreport.com</a>
            {' '}→ choose a bureau → download/print-to-PDF. Then come back.
          </p>
          <MonitorCard
            headline="Or skip the PDF entirely"
            sub="Connect automatic 3-bureau credit monitoring through our partner — no download needed, reports and alerts included."
          />
        </>
      ) : (
        <div className="py-10 text-center">
          <p className="text-lg font-semibold text-slate-100">
            {stage.step === 'extracting' ? 'Reading the PDF in your browser…' : 'Analyzing your accounts…'}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            {stage.step === 'extracting' ? 'The file never leaves your device.' : 'A few seconds — identifying creditors, balances, and statuses.'}
          </p>
        </div>
      )}
    </div>
  );
}

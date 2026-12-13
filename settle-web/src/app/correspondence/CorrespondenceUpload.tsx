'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';
import { getAuthenticatedApi } from '@/lib/api';
import DisputeProUpsell, { isUpgradeRequiredError } from '@/components/DisputeProUpsell';

interface AnalysisOption {
  label: string;
  body: string;
  tradeoff: string;
}

interface Analysis {
  type: string;
  sender?: string;
  senderKind?: string;
  accountLast4?: string;
  amountDemanded?: number;
  deadline?: string;
  summary?: string;
  keyFacts?: string[];
  urgency?: 'immediate' | 'soon' | 'informational';
  options?: AnalysisOption[];
  warnings?: string[];
}

interface AnalyzeResult {
  id: string;
  type: string;
  sender?: string;
  senderKind?: string;
  accountLast4?: string;
  linkedDisputeItem: boolean;
  analysis: Analysis;
  disclaimer: string;
}

type Stage =
  | { step: 'upgrade' }
  | { step: 'upload' }
  | { step: 'reading' }
  | { step: 'analyzing' }
  | { step: 'result'; result: AnalyzeResult };

async function extractText(file: File, onProgress: (msg: string) => void): Promise<string> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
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
  // Image path — OCR in-browser with tesseract; the photo never leaves the device.
  // Engine + language data are self-hosted in /tess (CSP blocks the default CDN,
  // and self-hosting keeps the privacy posture consistent with report-import).
  onProgress('Running OCR in your browser — first load downloads the recognition engine…');
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    workerPath: '/tess/worker.min.js',
    corePath: '/tess',
    langPath: '/tess',
    gzip: true,
    cacheMethod: 'write',
  });
  try {
    const result = await worker.recognize(file);
    return result.data.text;
  } finally {
    await worker.terminate();
  }
}

const TYPE_LABELS: Record<string, string> = {
  collection_demand: 'Collection demand',
  bureau_response: 'Bureau response',
  validation_notice: 'Validation notice',
  settlement_offer: 'Settlement offer',
  lawsuit: 'LAWSUIT / COURT DOCUMENT',
  tax_form: 'Tax form',
  account_statement: 'Account statement',
  other: 'Letter',
};

const KIND_LABELS: Record<string, string> = {
  original_creditor: 'Original creditor — FDCPA generally does NOT apply (CA Rosenthal Act excepted)',
  third_party_collector: 'Third-party collector — FDCPA rights DO apply',
  bureau: 'Credit bureau',
  court: 'Court',
  unknown: 'Sender type unclear',
};

export default function CorrespondenceUpload() {
  const [token, setToken] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>({ step: 'upload' });
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState('');

  useEffect(() => {
    setToken(getToken());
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
        <p className="text-slate-200">Sign in first — analyses save to your account so deadlines don&apos;t get lost.</p>
        <Link href="/login?next=/correspondence" className="mt-4 inline-block rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400">
          Sign in / create account
        </Link>
      </div>
    );
  }

  async function handleFile(file: File) {
    setError('');
    setProgress('');
    setStage({ step: 'reading' });
    try {
      const text = await extractText(file, setProgress);
      if (text.trim().length < 100) {
        throw new Error('Almost no text came out of that file. For photos: flat page, good light, fill the frame. Scanned-image PDFs need the photo treatment instead.');
      }
      setStage({ step: 'analyzing' });
      const result = await getAuthenticatedApi()<AnalyzeResult>('/correspondence/analyze', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setStage({ step: 'result', result });
    } catch (err) {
      if (isUpgradeRequiredError(err)) {
        setStage({ step: 'upgrade' });
        return;
      }
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setStage({ step: 'upload' });
    }
  }

  if (stage.step === 'result') {
    const { result } = stage;
    const a = result.analysis;
    const isLawsuit = result.type === 'lawsuit';
    return (
      <div className="mt-10 space-y-5">
        {isLawsuit ? (
          <div className="rounded-xl border-2 border-red-500 bg-red-950/50 p-6">
            <p className="text-lg font-bold text-red-300">⚠ This looks like a court document.</p>
            <p className="mt-2 text-sm leading-6 text-red-200">
              Court deadlines are strict and missing them usually means an automatic loss (default judgment).
              SI does not analyze lawsuits beyond this warning — <strong>consult a licensed attorney promptly</strong>.
              Many offer free consultations, and legal-aid organizations serve qualifying households at no cost.
            </p>
          </div>
        ) : null}

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
              isLawsuit ? 'bg-red-500 text-white'
              : a.urgency === 'immediate' ? 'bg-red-500/20 text-red-300 border border-red-500/50'
              : a.urgency === 'soon' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
              : 'bg-slate-700 text-slate-300'
            }`}>
              {TYPE_LABELS[result.type] || 'Letter'}
            </span>
            {result.accountLast4 ? (
              <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">account •••• {result.accountLast4}</span>
            ) : null}
            {result.linkedDisputeItem ? (
              <span className="rounded-full bg-emerald-500/20 border border-emerald-500/50 px-3 py-1 text-xs text-emerald-300">
                linked to your dispute inventory
              </span>
            ) : null}
          </div>
          {result.sender ? (
            <p className="mt-4 text-lg font-semibold text-slate-100">{result.sender}</p>
          ) : null}
          <p className="mt-1 text-xs text-slate-400">{KIND_LABELS[result.senderKind || 'unknown']}</p>
          {a.summary ? <p className="mt-4 text-sm leading-6 text-slate-200">{a.summary}</p> : null}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {a.amountDemanded ? (
              <div className="rounded-lg bg-slate-950/60 p-3">
                <p className="text-xs text-slate-500">amount demanded now</p>
                <p className="text-lg font-bold text-slate-100">${a.amountDemanded.toLocaleString()}</p>
              </div>
            ) : null}
            {a.deadline ? (
              <div className="rounded-lg bg-slate-950/60 p-3">
                <p className="text-xs text-slate-500">deadline in the letter</p>
                <p className="text-lg font-bold text-amber-300">{a.deadline}</p>
              </div>
            ) : null}
          </div>

          {a.keyFacts?.length ? (
            <div className="mt-5">
              <p className="text-sm font-semibold text-slate-200">What matters in this letter</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-300">
                {a.keyFacts.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
          ) : null}
        </div>

        {a.options?.length ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <p className="font-semibold text-slate-100">Your options — you decide</p>
            <div className="mt-4 space-y-4">
              {a.options.map((opt, i) => (
                <div key={i} className="rounded-lg border border-slate-700 bg-slate-950/50 p-4">
                  <p className="font-semibold text-emerald-300">{i + 1}. {opt.label}</p>
                  <p className="mt-1.5 text-sm leading-6 text-slate-200">{opt.body}</p>
                  {opt.tradeoff ? <p className="mt-2 text-xs leading-5 text-slate-400"><span className="font-semibold text-slate-300">Tradeoff:</span> {opt.tradeoff}</p> : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {a.warnings?.length ? (
          <div className="rounded-xl border border-amber-800/60 bg-amber-950/30 p-6">
            <p className="font-semibold text-amber-200">What people get wrong about this</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-amber-100/90">
              {a.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </div>
        ) : null}

        <p className="text-xs leading-5 text-slate-500">{result.disclaimer}</p>

        <div className="flex flex-wrap gap-3">
          <button onClick={() => setStage({ step: 'upload' })} className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400">
            Analyze another letter
          </button>
          <Link href="/dashboard/disputes" className="rounded-lg border border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-500">
            Open dispute workspace
          </Link>
        </div>
      </div>
    );
  }

  if (stage.step === 'upgrade') {
    return (
      <div className="mt-10 space-y-4">
        <DisputeProUpsell reason="Your first letter analysis is free. Unlimited letter analysis — every collections demand, bureau response, and settlement offer — is part of Dispute Pro." />
        <button onClick={() => setStage({ step: 'upload' })} className="text-sm text-slate-400 underline hover:text-slate-200">
          ← back
        </button>
      </div>
    );
  }

  return (
    <div className="mt-10 rounded-xl border border-slate-800 bg-slate-900/60 p-8">
      {stage.step === 'upload' ? (
        <>
          <label
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors ${
              dragOver ? 'border-emerald-400 bg-emerald-950/30' : 'border-slate-700 hover:border-emerald-600'
            }`}
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true); }}
            onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true); }}
            onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setDragOver(false); }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(false);
              const f = e.dataTransfer?.files?.[0];
              if (f) void handleFile(f);
            }}
          >
            <span className="text-lg font-semibold text-slate-100">
              {dragOver ? 'Drop it — reading happens in your browser' : 'Drop the letter here'}
            </span>
            <span className="mt-1 text-sm text-slate-400">photo (jpg/png) or PDF — or click to choose</span>
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
              }}
            />
          </label>
          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
          <p className="mt-4 text-xs text-slate-500">
            Photo tips: lay the letter flat, fill the frame, avoid glare and shadows. Multi-page letters: PDF scans analyze best.
          </p>
        </>
      ) : (
        <div className="py-10 text-center">
          <p className="text-lg font-semibold text-slate-100">
            {stage.step === 'reading' ? 'Reading the letter in your browser…' : 'SI is analyzing it…'}
          </p>
          <p className="mt-2 text-sm text-slate-400">
            {stage.step === 'reading' ? progress || 'The file never leaves your device.' : 'Identifying the sender type, deadlines, and your options — a few seconds.'}
          </p>
        </div>
      )}
    </div>
  );
}

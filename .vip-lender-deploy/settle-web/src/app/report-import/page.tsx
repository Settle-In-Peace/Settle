import type { Metadata } from 'next';
import Link from 'next/link';
import ReportImport from './ReportImport';

export const metadata: Metadata = {
  title: 'Import Your Credit Report — Debts Organize Themselves | Settle In Peace',
  description:
    'Upload your free credit report from annualcreditreport.com and your accounts extract automatically — review them, then add them to your debt tracking in one click. The PDF never leaves your browser.',
  alternates: { canonical: '/report-import' },
};

export default function ReportImportPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-4xl px-6 py-14">
        <Link href="/dashboard" className="inline-block text-sm text-slate-400 hover:text-slate-200 mb-6">
          ← Back to Dashboard
        </Link>
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Credit report import</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight">Your debts, organized in minutes — not typed in by hand.</h1>
        <div className="mt-6 max-w-3xl space-y-4 text-slate-300">
          <p>
            You&apos;re entitled to free weekly credit reports from all three bureaus at{' '}
            <a href="https://www.annualcreditreport.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline">
              annualcreditreport.com
            </a>{' '}
            — the only official source. Download any bureau&apos;s report as a PDF, then drop it here.
          </p>
          <p>
            <strong className="text-slate-100">Privacy by design:</strong> the PDF is read inside your own browser —
            the file itself is never uploaded. Only the extracted text is analyzed, we keep only the account
            list you confirm, and you review everything before anything is saved.
          </p>
        </div>
        <ReportImport />
      </div>
    </main>
  );
}

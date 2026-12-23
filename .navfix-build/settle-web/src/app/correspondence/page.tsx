import type { Metadata } from 'next';
import Link from 'next/link';
import CorrespondenceUpload from './CorrespondenceUpload';

export const metadata: Metadata = {
  title: 'Letter Analysis — SI Reads Creditor Mail | Settle In Peace',
  description:
    'Upload a photo or PDF of any creditor, collector, or bureau letter. SI identifies what it is, what deadlines matter, and your options — educational analysis, you decide what to do.',
  alternates: { canonical: '/correspondence' },
};

export default function CorrespondencePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-4xl px-6 py-14">
        <Link href="/dashboard" className="inline-block text-sm text-slate-400 hover:text-slate-200 mb-6">
          ← Back to Dashboard
        </Link>
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Letter analysis</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight">Got a letter from a creditor? Know exactly what it is — before you react.</h1>
        <div className="mt-6 max-w-3xl space-y-4 text-slate-300">
          <p>
            Drop a photo or PDF of any letter from a creditor, collector, or credit bureau. SI identifies what kind of
            letter it is, whether the sender is the original creditor or a third-party collector (the legal difference matters),
            which deadlines are real, and what your honest options are.
          </p>
          <p>
            <strong className="text-slate-100">Privacy by design:</strong> the image or PDF is read inside your own browser —
            the file itself is never uploaded. Only the extracted text is analyzed.
          </p>
          <p className="text-sm text-slate-400">
            Educational software output — not legal advice. Anything involving a court or lawsuit: consult a licensed attorney promptly.
          </p>
        </div>
        <CorrespondenceUpload />
      </div>
    </main>
  );
}

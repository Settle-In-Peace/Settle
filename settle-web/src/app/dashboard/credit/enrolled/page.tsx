'use client';

import Link from 'next/link';

/**
 * Landing target for the vendor SMFA verification link. The applicant
 * clicks the link in their email/SMS, the vendor redirects them here,
 * and they return to the wizard to finish (validate + complete + payment).
 */
export default function EnrolledRedirectPage() {
  return (
    <div className="max-w-lg mx-auto py-16 px-4 text-center">
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-8">
        <h1 className="text-xl font-bold text-emerald-800 dark:text-emerald-200 mb-3">
          Verification link confirmed
        </h1>
        <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-6">
          Your identity verification link was opened successfully. Continue your
          enrollment to finish setting up your credit monitoring membership.
        </p>
        <Link
          href="/dashboard/credit/enroll"
          className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white inline-block"
        >
          Continue enrollment
        </Link>
      </div>
    </div>
  );
}

'use client';

import { usePathname, useRouter } from 'next/navigation';

export default function DashboardBackNav() {
  const pathname = usePathname();
  const router = useRouter();

  if (!pathname || pathname === '/dashboard' || pathname === '/dashboard/') return null;
  // Credit-monitoring pages carry their own contextual breadcrumb
  // ("← Back to Credit Monitoring") — rendering the generic layout back
  // button there duplicates the exact same destination.
  if (pathname.startsWith('/dashboard/credit')) return null;

  const trimmed = pathname.replace(/\/+$/, '');
  const segments = trimmed.split('/').filter(Boolean);
  const parentPath = segments.length > 2 ? `/${segments.slice(0, -1).join('/')}` : '/dashboard';
  const label = parentPath === '/dashboard' ? 'Back to Dashboard' : 'Back';

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => router.push(parentPath)}
        className="inline-flex items-center gap-1.5 text-sm text-zinc-500 transition-colors hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
        </svg>
        {label}
      </button>
    </div>
  );
}

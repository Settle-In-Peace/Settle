'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import DashboardSidebar from './DashboardSidebar';
import { isAuthenticated } from '../lib/authUtils';

/**
 * Global workspace shell. Logged-in members get the workspace sidebar on
 * EVERY page — including public SEO surfaces like the Credit Pulls Database —
 * so a signed-in user is never stranded outside the app. Visitors see the
 * public page exactly as before (the shell is a passthrough), which keeps
 * the SEO/marketing experience untouched.
 *
 * Auth-only routes that must stay chromeless (login/signup flows render fine
 * either way — a logged-in user there is an edge case, and the nav is honest).
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname() || '';
  useEffect(() => { setMounted(true); }, []);

  // Staff console has its own chrome — never inject the consumer sidebar.
  const staff = pathname.startsWith('/staff');
  if (!mounted || staff || !isAuthenticated()) return <>{children}</>;

  return (
    <div className="flex flex-col lg:flex-row">
      <DashboardSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

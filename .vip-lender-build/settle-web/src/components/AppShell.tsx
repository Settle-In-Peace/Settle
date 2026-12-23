'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import DashboardSidebar from './DashboardSidebar';
import { isAuthenticated } from '../lib/authUtils';

/**
 * Global workspace shell. Logged-in members get the workspace sidebar on
 * workspace pages. Public marketing/conversion surfaces render clean even
 * for signed-in members — the top Navigation already carries their workspace
 * links, so nobody is stranded, and marketing layouts stay intact.
 */
/**
 * Public marketing/conversion surfaces never get the workspace sidebar —
 * a signed-in member already has workspace links in the top Navigation, so
 * the sidebar here is redundant chrome that breaks the marketing layout
 * (owner-reported 2026-12-17: homepage and sidebar rendering at once).
 * Workspace pages keep the shell; anything not listed here behaves exactly
 * as before.
 */
const PUBLIC_SURFACES = [
  '/assessment', '/attorneys', '/affiliates', '/calculators', '/coaching',
  '/compare', '/credit-disputes', '/credit-pulls', '/daas', '/debt-playbook',
  '/debt-relief', '/disclosures', '/forgot-password', '/learn', '/login',
  '/marketplace', '/partners', '/privacy', '/privacy-app', '/providers',
  '/questions', '/r', '/refund', '/register', '/relief-options',
  '/reset-password', '/roadmap', '/settlement', '/terms', '/tools',
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname() || '';
  useEffect(() => { setMounted(true); }, []);

  // Staff console has its own chrome — never inject the consumer sidebar.
  const staff = pathname.startsWith('/staff');
  const publicSurface =
    pathname === '/' || PUBLIC_SURFACES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!mounted || staff || publicSurface || !isAuthenticated()) return <>{children}</>;

  return (
    <div className="flex flex-col lg:flex-row">
      <DashboardSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

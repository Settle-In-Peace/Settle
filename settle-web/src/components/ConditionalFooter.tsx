'use client';
import { usePathname } from 'next/navigation';
import Footer from './Footer';

// Internal workspaces (sales/admin/crm) have their own chrome — the public
// marketing footer doesn't belong there. The feedback widget is mounted
// separately in the root layout because it is intentionally site-wide.
export default function ConditionalFooter() {
  const pathname = usePathname();
  if (['/sales', '/admin', '/crm'].some((p) => pathname.startsWith(p))) {
    return null;
  }
  return <Footer />;
}

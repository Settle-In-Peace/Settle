import type { Metadata } from 'next';
import ImpersonationBanner from '@/components/ImpersonationBanner';
export const metadata: Metadata = { title: 'Dashboard | Settle In Peace', description: 'View your Settle In Peace account dashboard.', robots: { index: false, follow: false } };
export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <ImpersonationBanner />
      {children}
    </>
  );
}

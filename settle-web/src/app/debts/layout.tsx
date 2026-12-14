import type { Metadata } from 'next';
import DashboardSidebar from '../../components/DashboardSidebar';

export const metadata: Metadata = { title: 'My Debts | Settle In Peace', description: 'Track and organize your debts in one secure place.', robots: { index: false, follow: false } };

export default function DebtsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex flex-col lg:flex-row">
      <DashboardSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

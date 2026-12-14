import type { Metadata } from 'next';
import DashboardSidebar from '../../components/DashboardSidebar';

export const metadata: Metadata = { title: 'Financial Coaching | Settle In Peace', description: 'Set budgets and goals to build a more confident financial future.', alternates: { canonical: '/coaching' } };

export default function CoachingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex flex-col lg:flex-row">
      <DashboardSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

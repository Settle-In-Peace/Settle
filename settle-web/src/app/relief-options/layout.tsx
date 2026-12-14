import type { Metadata } from 'next';
import DashboardSidebar from '../../components/DashboardSidebar';

export const metadata: Metadata = { title: 'Debt Relief Options | Settle In Peace', description: 'Compare debt relief options and tools for your situation.' };

export default function ReliefOptionsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex flex-col lg:flex-row">
      <DashboardSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

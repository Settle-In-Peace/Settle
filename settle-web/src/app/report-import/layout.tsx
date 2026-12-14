import type { Metadata } from 'next';
import DashboardSidebar from '../../components/DashboardSidebar';

export const metadata: Metadata = { title: 'Import Credit Report | Settle In Peace', description: 'Import a credit report PDF to organize your debts and scan for disputable items.', robots: { index: false, follow: false } };

export default function ReportImportLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex flex-col lg:flex-row">
      <DashboardSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

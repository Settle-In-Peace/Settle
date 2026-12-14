import type { Metadata } from 'next';
import DashboardSidebar from '../../components/DashboardSidebar';

export const metadata: Metadata = { title: 'Settings | Settle In Peace', description: 'Manage your Settle In Peace account settings.', robots: { index: false, follow: false } };

export default function SettingsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex flex-col lg:flex-row">
      <DashboardSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

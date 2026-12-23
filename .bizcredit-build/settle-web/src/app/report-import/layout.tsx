import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Import Credit Report | Settle In Peace', description: 'Import a credit report PDF to organize your debts and scan for disputable items.', robots: { index: false, follow: false } };

export default function ReportImportLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>{children}</>
  );
}

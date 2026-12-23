import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Debt Relief Options | Settle In Peace', description: 'Compare debt relief options and tools for your situation.' };

export default function ReliefOptionsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>{children}</>
  );
}

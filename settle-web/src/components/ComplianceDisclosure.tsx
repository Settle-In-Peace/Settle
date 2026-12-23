'use client';

import { useState } from 'react';
import Link from 'next/link';

/**
 * ComplianceDisclosure
 *
 * A collapsible/expandable disclosure component containing the required CFPB
 * and FTC disclosures for debt settlement marketing. Renders Schema.org
 * structured data (WebPage / Disclaimer) so search engines and compliance
 * crawlers can identify the disclosures.
 *
 * Usage:
 *   <ComplianceDisclosure />                       // collapsible, open by default
 *   <ComplianceDisclosure defaultOpen={false} />   // collapsible, closed by default
 *   <ComplianceDisclosure variant="inline" />      // always-expanded inline block
 */

export const CFPB_DISCLOSURES: string[] = [
  'Debt settlement services may have a negative impact on your credit rating.',
  'Debt settlement programs may not be suitable for all consumers.',
  'Settled debt may be considered taxable income by the IRS. Forgiven debt over $600 may generate a 1099-C tax form.',
  'We are not a law firm and this is not legal advice. You should consult an attorney for legal guidance.',
  'Results are not guaranteed and vary by individual circumstances. Not all clients complete their program.',
  'Fees may apply for debt settlement services. Provider fees typically range from 15% to 25% of enrolled debt.',
];

interface ComplianceDisclosureProps {
  /** Start expanded (default: true) */
  defaultOpen?: boolean;
  /** "collapsible" (default) or "inline" (always visible) */
  variant?: 'collapsible' | 'inline';
  /** Optional title override */
  title?: string;
  /** Extra class on the outer wrapper */
  className?: string;
}

export default function ComplianceDisclosure({
  defaultOpen = true,
  variant = 'collapsible',
  title = 'Important Disclosures',
  className = '',
}: ComplianceDisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const isInline = variant === 'inline';

  // Schema.org structured data: marks this block as a Disclaimer WebPage element.
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Debt Settlement Disclosures',
    description:
      'CFPB and FTC required disclosures for debt settlement marketing, including credit impact, tax implications, and fee disclosures.',
    about: {
      '@type': 'Thing',
      name: 'Debt Settlement Disclosures',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Settle In Peace, Inc.',
    },
  };

  const body = (
    <div className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed space-y-3">
      <ul className="space-y-2">
        {CFPB_DISCLOSURES.map((d) => (
          <li key={d} className="flex gap-2.5">
            <span
              aria-hidden="true"
              className="mt-[7px] h-1 w-1 flex-shrink-0 rounded-full bg-zinc-400 dark:bg-zinc-500"
            />
            <span>{d}</span>
          </li>
        ))}
      </ul>
      <p className="border-t border-zinc-200/80 dark:border-zinc-800 pt-3">
        Settle In Peace is a marketplace, not a debt settlement provider. We are
        not affiliated with any government agency, including the CFPB or FTC.{' '}
        <Link
          href="/disclosures"
          className="font-medium text-zinc-800 dark:text-zinc-200 underline decoration-zinc-400/60 underline-offset-2 hover:decoration-zinc-700 dark:hover:decoration-zinc-300"
        >
          View full disclosures
        </Link>
        . To submit a complaint, visit the{' '}
        <a
          href="https://www.consumerfinance.gov/complaint/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-zinc-800 dark:text-zinc-200 underline decoration-zinc-400/60 underline-offset-2 hover:decoration-zinc-700 dark:hover:decoration-zinc-300"
        >
          CFPB complaint portal
        </a>
        .
      </p>
    </div>
  );

  const shield = (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-zinc-900 text-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1 1 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    </span>
  );

  const chevron = (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`flex-shrink-0 text-zinc-400 transition-transform duration-200 ${
        open ? 'rotate-180' : ''
      }`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );

  return (
    <section
      className={`overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)] dark:border-zinc-800 dark:bg-zinc-900/80 dark:shadow-none ${className}`}
      aria-label="Compliance disclosures"
      itemScope
      itemType="https://schema.org/WebPage"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />

      {isInline ? (
        <div className="p-5">
          <div className="mb-3 flex items-center gap-2.5">
            {shield}
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              {title}
            </h3>
          </div>
          {body}
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="w-full flex items-center gap-2.5 px-5 py-4 text-left cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
          >
            {shield}
            <span className="flex-1 text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              {title}
            </span>
            {chevron}
          </button>
          {open && (
            <div className="border-t border-zinc-200/80 dark:border-zinc-800 px-5 py-4">
              {body}
            </div>
          )}
        </>
      )}
    </section>
  );
}

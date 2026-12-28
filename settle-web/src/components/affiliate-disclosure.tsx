/**
 * FTC 16 CFR 255 disclosure — mandatory adjacency rule: this renders next to
 * every affiliate placement, never only in a footer. Do not restyle it into
 * invisibility; legibility at a glance is the compliance requirement.
 */
export default function AffiliateDisclosure({ className = '' }: { className?: string }) {
  return (
    <p className={`text-xs text-zinc-500 dark:text-zinc-400 ${className}`}>
      Disclosure: Settle In Peace may earn a commission when you apply for a card through these
      links, at no cost to you. Card terms shown here come from the issuer or affiliate network —
      always review the issuer&apos;s own terms before applying.
    </p>
  );
}

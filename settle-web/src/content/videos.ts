// Video library content for the Settle In Peace video education hub (/learn/videos).
// Faceless 60-90 second narrated shorts (YouTube Shorts/TikTok/Reels format),
// product-led: every video ends at one of the platform's free tools.
// The transcript field holds the COMPLETE spoken-word script — it doubles as
// the production narration script and the on-page SEO transcript content.

import type { ContentBlock } from './articles';

export type VideoToolKey =
  | 'validation-letter'
  | 'report-import'
  | 'credit-monitoring'
  | 'cfpb'
  | 'assessment'
  | 'calculators';

export interface Video {
  slug: string;
  title: string;
  description: string;
  durationSec: number; // target runtime in seconds (60-90s short format)
  publishedAt: string; // ISO date
  category: string; // reuse the learn article categories
  keywords: string[];
  youtubeId: string; // YouTube video ID — empty string until the video is rendered/published
  transcript: ContentBlock[]; // full spoken-word script, in narration order
  relatedTool: VideoToolKey;
  relatedToolLabel: string;
  relatedToolHref: string;
  status: 'published' | 'coming-soon';
}

export const videos: Video[] = [
  // ============================================================
  // 1. The 30-day letter that stops debt collectors
  // ============================================================
  {
    slug: 'validation-letter-stops-debt-collectors',
    title: 'The 30-Day Letter That Stops Debt Collectors',
    description:
      'You have 30 days after a collector contacts you to send one letter that legally pauses all collection activity until they prove the debt. Here is exactly how it works.',
    durationSec: 80,
    publishedAt: '2026-12-04',
    category: 'Debt Settlement',
    keywords: [
      'debt validation letter',
      'stop debt collectors',
      'FDCPA validation',
      'how to respond to a debt collector',
    ],
    youtubeId: '',
    transcript: [
      {
        type: 'p',
        text: "A debt collector just contacted you — and you have exactly thirty days to use the most powerful tool in consumer law: the debt validation letter.",
      },
      {
        type: 'p',
        text: "Under the Fair Debt Collection Practices Act, once they receive it the collector must stop all collection activity — no calls, no letters, no credit reporting — until they mail you proof. Proof the debt is yours, proof of the amount, proof they have the legal right to collect it.",
      },
      {
        type: 'p',
        text: "Here's the part nobody tells you: a huge share of collection accounts can't be fully validated. Debts get sold and resold, paperwork gets lost, and amounts get inflated with fees that were never in the original agreement. If they can't prove it, collection activity can't continue.",
      },
      {
        type: 'p',
        text: "One rule: send the letter certified mail, keep the receipt, and don't admit the debt is yours on the phone — let the letter do the talking.",
      },
      {
        type: 'p',
        text: "We built a free validation letter generator that writes the whole letter for you in about two minutes, with the exact language collectors are required to respond to. It's linked below — use it before day thirty. Educational content, not financial or legal advice.",
      },
    ],
    relatedTool: 'validation-letter',
    relatedToolLabel: 'Free Validation Letter Generator',
    relatedToolHref: '/relief-options',
    status: 'coming-soon',
  },

  // ============================================================
  // 2. Why your credit score dropped after you PAID OFF a card
  // ============================================================
  {
    slug: 'credit-score-dropped-after-paying-off-card',
    title: 'Why Your Credit Score Dropped After You Paid Off a Card',
    description:
      'Paying off a credit card should help your score — so why did it drop? The answer is utilization math, and once you see it, you can control it.',
    durationSec: 80,
    publishedAt: '2026-12-04',
    category: 'Credit & Credit Score',
    keywords: [
      'credit score dropped after paying off card',
      'credit utilization',
      'why did my credit score drop',
      'pay off credit card score drop',
    ],
    youtubeId: '',
    transcript: [
      {
        type: 'p',
        text: "You finally paid off a credit card — and your credit score dropped. Here's why that's not a mistake. It's math. Your score cares about two things you just changed: utilization and available credit.",
      },
      {
        type: 'p',
        text: "If you closed the card after paying it off, you erased that card's credit limit from your total available credit. Say you had ten thousand dollars in total limits and two thousand in balances — that's twenty percent utilization. Close a five-thousand-dollar card and suddenly you're at forty percent. Same debt. Double the utilization. Lower score.",
      },
      {
        type: 'p',
        text: "Second: even if you kept the card open, a zero balance across every single card can cost you a few points, because scoring models want to see at least one small active balance — proof you're using credit, not just sitting on it.",
      },
      {
        type: 'p',
        text: "The fix? Pay cards down, but keep them open — and let one card report a tiny balance, even ten dollars, before the statement closes.",
      },
      {
        type: 'p',
        text: "Want to see exactly how your utilization moves month to month? Our free credit monitoring dashboard tracks it for you — link below. Educational content, not financial advice.",
      },
    ],
    relatedTool: 'credit-monitoring',
    relatedToolLabel: 'Free Credit Monitoring Dashboard',
    relatedToolHref: '/dashboard/credit',
    status: 'coming-soon',
  },

  // ============================================================
  // 3. The billing-error audit: find $50-200/month in 20 minutes
  // ============================================================
  {
    slug: 'billing-error-audit-find-hidden-money',
    title: 'The Billing-Error Audit: Find $50–200 a Month in 20 Minutes',
    description:
      'A one-time, twenty-minute line-by-line audit of your bank statements that finds zombie subscriptions, forgotten trials, and billing errors — plus how to dispute them under the FCBA.',
    durationSec: 85,
    publishedAt: '2026-12-04',
    category: 'Budgeting',
    keywords: [
      'billing error audit',
      'zombie subscriptions',
      'find hidden charges',
      'fair credit billing act dispute',
      'save money on bills',
    ],
    youtubeId: '',
    transcript: [
      {
        type: 'p',
        text: "You are almost certainly paying for something you don't use — and finding it takes twenty minutes, once. It's called the billing-error audit, and here's how it works.",
      },
      {
        type: 'p',
        text: "Open your last two months of bank and card statements. Go line by line, and put every recurring charge into one of three buckets. Bucket one: charges you recognize and still want. Bucket two: zombie subscriptions — the free trial that converted, the streaming service you forgot, the app billing you annually. Bucket three: charges you don't recognize at all.",
      },
      {
        type: 'p',
        text: "Now the tactics. For bucket two, don't just cancel — many services will refund the most recent charge if you ask within a few days of the bill. A two-minute chat can put real money back. For bucket three, look up the merchant descriptor online. Half the time it's a legitimate charge under a weird corporate name.",
      },
      {
        type: 'p',
        text: "The other half? That's a billing error — and under the Fair Credit Billing Act, your card issuer must investigate it if you dispute it in writing within sixty days of the statement.",
      },
      {
        type: 'p',
        text: "Most people find fifty to two hundred dollars a month this way. Want to see what that money does to your debt payoff timeline? Run it through our free calculators — link below. Educational content, not financial advice.",
      },
    ],
    relatedTool: 'calculators',
    relatedToolLabel: 'Free Debt Payoff Calculators',
    relatedToolHref: '/calculators',
    status: 'coming-soon',
  },

  // ============================================================
  // 4. AZEO: the credit utilization trick almost nobody uses
  // ============================================================
  {
    slug: 'azeo-credit-utilization-trick',
    title: 'AZEO: The Credit Utilization Trick Almost Nobody Uses',
    description:
      'All Zero Except One — the statement-timing technique that controls exactly what the credit bureaus see, without paying a cent of interest.',
    durationSec: 80,
    publishedAt: '2026-12-04',
    category: 'Credit & Credit Score',
    keywords: [
      'AZEO method',
      'all zero except one',
      'credit utilization trick',
      'statement closing date credit score',
    ],
    youtubeId: '',
    transcript: [
      {
        type: 'p',
        text: "There's a credit utilization trick called AZEO — all zero except one — and almost nobody uses it. Here's the idea. Your credit score doesn't just care how much of your credit you use. It also cares how many cards report a balance at all.",
      },
      {
        type: 'p',
        text: "Scoring models can penalize you when every single card reports zero, because it looks like you're not using credit. But they also penalize you when too many cards carry balances. AZEO threads the needle: pay every card down to zero before its statement closes — except one. That one card reports a small balance, ideally one to three percent of its limit. Not zero. Not thirty percent. Just a few dollars.",
      },
      {
        type: 'p',
        text: "Here's the timing detail most people miss: your balance is usually reported on your statement closing date, not your due date. So you pay in full before the statement cuts, leave the tiny balance on that one card, let it report, then pay it off after. You never pay a cent of interest — you just control what the bureaus see.",
      },
      {
        type: 'p',
        text: "Results vary for everyone, but this is one of the most-discussed optimization tactics in credit communities for a reason. Track how your own utilization reports month to month with our free credit monitoring dashboard — link below. Educational content, not financial advice.",
      },
    ],
    relatedTool: 'credit-monitoring',
    relatedToolLabel: 'Free Credit Monitoring Dashboard',
    relatedToolHref: '/dashboard/credit',
    status: 'coming-soon',
  },

  // ============================================================
  // 5. How to read your credit report like a collector does
  // ============================================================
  {
    slug: 'read-credit-report-like-a-collector',
    title: 'How to Read Your Credit Report Like a Collector Does',
    description:
      'Before a collector ever calls you, they have already scored your credit report. Here are the four things they look for — and how to use that knowledge against them.',
    durationSec: 88,
    publishedAt: '2026-12-04',
    category: 'Credit Repair',
    keywords: [
      'how to read a credit report',
      'what debt collectors see',
      'credit report errors',
      'dispute credit report',
    ],
    youtubeId: '',
    transcript: [
      {
        type: 'p',
        text: "Before a debt collector ever dials your number, they've already read your credit report — and they're scoring you. Today I'll show you how to read your own report the way they do.",
      },
      {
        type: 'p',
        text: "First thing they look at: your payment history. Every thirty-day late mark tells them exactly when you started struggling — and how long it's been since you paid anyone.",
      },
      {
        type: 'p',
        text: "Second: open versus charged-off accounts. Charge-offs tell them other creditors already gave up — which often means they bought your debt for pennies, and almost anything you pay is profit.",
      },
      {
        type: 'p',
        text: "Third — the one almost nobody knows: your recent credit applications. New inquiries suggest you may still qualify for credit, which means access to money — a priority target. Fourth: your addresses and employers. Every job and address you put on a credit application can end up on your report — that's how they find you.",
      },
      {
        type: 'p',
        text: "Now flip it. Pull your reports free at annualcreditreport dot com and read them through their eyes. Errors? Dispute them — inaccurate information must be corrected. Or import your report into our free tool — it reads it line by line and flags exactly what a collector would zero in on. Link below. Educational content, not financial advice.",
      },
    ],
    relatedTool: 'report-import',
    relatedToolLabel: 'Free Credit Report Import Tool',
    relatedToolHref: '/report-import',
    status: 'coming-soon',
  },
];

// ---------------------------------------------------------------
// Helper functions (mirror articles.ts conventions)
// ---------------------------------------------------------------

export function getAllVideos(): Video[] {
  return [...videos].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
}

export function getVideoBySlug(slug: string): Video | undefined {
  return videos.find(v => v.slug === slug);
}

export function getAllVideoSlugs(): string[] {
  return videos.map(v => v.slug);
}

export function getFeaturedVideo(): Video | undefined {
  return getAllVideos()[0];
}

export function getVideosByCategory(category: string): Video[] {
  return videos.filter(v => v.category === category);
}

export function getVideoCategoryCounts(): Record<string, number> {
  return videos.reduce((acc, v) => {
    acc[v.category] = (acc[v.category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
}

/** ISO 8601 duration string (e.g. PT1M20S) for VideoObject schema. */
export function iso8601Duration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `PT${s}S`;
  return s === 0 ? `PT${m}M` : `PT${m}M${s}S`;
}

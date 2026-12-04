import Link from 'next/link';
import type { Metadata } from 'next';
import {
  getAllVideos,
  getVideoCategoryCounts,
  type Video,
} from '../../../content/videos';
import AuthBackLink from '@/components/AuthBackLink';

export const metadata: Metadata = {
  title: 'Video Library — 60-Second Debt & Credit Education | Settle In Peace',
  description:
    'Short, honest videos on debt collectors, credit scores, utilization, billing errors, and your credit report — each with one concrete tactic you can use today.',
  alternates: { canonical: '/learn/videos' },
  openGraph: {
    title: 'Video Library — 60-Second Debt & Credit Education | Settle In Peace',
    description:
      'Short, honest videos on debt collectors, credit scores, and your credit report — each ending at a free tool you can use right now.',
    type: 'website',
    images: ['/og-image.png'],
  },
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function VideoCard({ video }: { video: Video }) {
  return (
    <Link
      href={`/learn/videos/${video.slug}`}
      className="group flex flex-col bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all"
    >
      {/* Thumbnail / placeholder — 9:16-aware: shorts render vertical, we show a 16:9 crop-safe frame */}
      <div className="relative aspect-video bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex items-center justify-center overflow-hidden">
        {video.youtubeId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`https://img.youtube.com/vi/${video.youtubeId}/hqdefault.jpg`}
            alt={video.title}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-white/90">
            <svg
              className="w-12 h-12"
              fill="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M8 5.14v14l11-7-11-7z" />
            </svg>
            {video.status === 'coming-soon' && (
              <span className="text-xs font-semibold uppercase tracking-wide text-blue-100">
                Video coming soon — read the transcript
              </span>
            )}
          </div>
        )}
        <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs font-semibold rounded px-1.5 py-0.5">
          {formatDuration(video.durationSec)}
        </span>
      </div>
      <div className="p-6 flex flex-col flex-1">
        <span className="inline-block self-start text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 rounded-full px-2.5 py-0.5 mb-3">
          {video.category}
        </span>
        <h3 className="text-lg font-bold text-black dark:text-white mb-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
          {video.title}
        </h3>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed mb-4 flex-1">
          {video.description}
        </p>
        <div className="flex items-center justify-between text-xs text-zinc-400 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <span>{formatDuration(video.durationSec)} watch</span>
          <span className="text-blue-600 dark:text-blue-400 font-medium">
            Free tool inside →
          </span>
        </div>
      </div>
    </Link>
  );
}

export default async function VideoLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const allVideos = getAllVideos();
  const counts = getVideoCategoryCounts();
  const activeCategory = category && counts[category] ? category : null;
  const shown = activeCategory
    ? allVideos.filter(v => v.category === activeCategory)
    : allVideos;

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <AuthBackLink />
      {/* Hero */}
      <section className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <p className="text-sm text-blue-200 font-semibold uppercase tracking-wide mb-3">
            Video Library
          </p>
          <h1 className="text-4xl sm:text-5xl font-black leading-tight mb-4">
            Debt and credit tactics in 90 seconds or less.
          </h1>
          <p className="text-xl text-blue-100 max-w-2xl leading-relaxed">
            Short, jargon-free videos — each one teaches a single concrete tactic and hands
            you a free tool to act on it. Full transcripts included on every page.
          </p>
        </div>
      </section>

      {/* Category filter chips — same visual language as /learn */}
      <section className="px-4 bg-zinc-50 dark:bg-zinc-950 border-y border-zinc-100 dark:border-zinc-900">
        <div className="max-w-5xl mx-auto py-6">
          <div className="flex flex-wrap gap-2">
            <Link
              href="/learn/videos"
              className={`inline-flex items-center px-4 py-2 text-sm font-semibold rounded-full transition-colors ${
                !activeCategory
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-blue-300 dark:hover:border-blue-700'
              }`}
            >
              All ({allVideos.length})
            </Link>
            {Object.keys(counts).map(cat => (
              <Link
                key={cat}
                href={`/learn/videos?category=${encodeURIComponent(cat)}`}
                className={`inline-flex items-center px-4 py-2 text-sm font-medium rounded-full transition-colors ${
                  activeCategory === cat
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-blue-300 dark:hover:border-blue-700'
                }`}
              >
                {cat} ({counts[cat]})
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Video grid */}
      <section className="py-16 px-4 bg-white dark:bg-black">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-black text-black dark:text-white mb-8">
            {activeCategory ? `${activeCategory} Videos` : 'All Videos'}
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {shown.map(video => (
              <VideoCard key={video.slug} video={video} />
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-4 bg-gradient-to-br from-green-50 to-blue-50 dark:from-zinc-950 dark:to-zinc-900">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-black text-black dark:text-white mb-4">
            Prefer reading?
          </h2>
          <p className="text-lg text-zinc-600 dark:text-zinc-400 mb-8">
            Every video ships with a full transcript — or dive into our in-depth written
            guides on debt settlement, credit, and more.
          </p>
          <Link
            href="/learn"
            className="inline-block px-10 py-4 bg-blue-600 text-white text-lg font-bold rounded-xl hover:bg-blue-700 transition-all shadow-lg"
          >
            Browse All Guides →
          </Link>
        </div>
      </section>
    </div>
  );
}

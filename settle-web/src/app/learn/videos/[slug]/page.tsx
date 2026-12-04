import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import AuthBackLink from '@/components/AuthBackLink';
import {
  getAllVideoSlugs,
  getVideoBySlug,
  getAllVideos,
  iso8601Duration,
  type Video,
} from '../../../../content/videos';
import type { ContentBlock } from '../../../../content/articles';

// Pre-render every video page at build time for SEO, and allow on-demand
// rendering for videos added after the build.
export const dynamicParams = true;
export function generateStaticParams() {
  return getAllVideoSlugs().map(slug => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const video = getVideoBySlug(slug);
  if (!video) {
    return { title: 'Video Not Found | Settle In Peace' };
  }
  return {
    title: `${video.title} | Settle In Peace`,
    description: video.description,
    alternates: { canonical: `/learn/videos/${video.slug}` },
    keywords: video.keywords,
    openGraph: {
      title: video.title,
      description: video.description,
      type: 'video.other',
      images: video.youtubeId
        ? [`https://img.youtube.com/vi/${video.youtubeId}/hqdefault.jpg`]
        : ['/og-image.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title: video.title,
      description: video.description,
    },
  };
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function renderBlock(block: ContentBlock, idx: number) {
  switch (block.type) {
    case 'h2':
      return (
        <h2
          key={idx}
          className="text-2xl font-black text-black dark:text-white mt-10 mb-4 scroll-mt-24"
        >
          {block.text}
        </h2>
      );
    case 'h3':
      return (
        <h3 key={idx} className="text-xl font-bold text-black dark:text-white mt-8 mb-3">
          {block.text}
        </h3>
      );
    case 'p':
      return (
        <p key={idx} className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
          {block.text}
        </p>
      );
    case 'ul':
      return (
        <ul
          key={idx}
          className="list-disc pl-6 space-y-2 text-zinc-700 dark:text-zinc-300 mb-4 leading-relaxed"
        >
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol
          key={idx}
          className="list-decimal pl-6 space-y-2 text-zinc-700 dark:text-zinc-300 mb-4 leading-relaxed"
        >
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>
      );
    case 'callout':
      return (
        <div
          key={idx}
          className="my-6 bg-blue-50 dark:bg-blue-950/40 border-l-4 border-blue-500 rounded-r-xl p-5"
        >
          <p className="text-blue-900 dark:text-blue-200 leading-relaxed font-medium">
            {block.text}
          </p>
        </div>
      );
    default:
      return null;
  }
}

function VideoEmbed({ video }: { video: Video }) {
  if (video.youtubeId) {
    // Shorts are vertical (9:16) but published embeds are watchable in a
    // responsive 16:9 frame; the frame is capped in width so vertical
    // footage never becomes unwatchably large.
    return (
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black shadow-lg">
        <iframe
          src={`https://www.youtube.com/embed/${video.youtubeId}`}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 w-full h-full"
        />
      </div>
    );
  }
  return (
    <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 flex flex-col items-center justify-center text-center px-8 shadow-lg">
      <svg
        className="w-16 h-16 text-white/80 mb-4"
        fill="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M8 5.14v14l11-7-11-7z" />
      </svg>
      <p className="text-white font-bold text-xl mb-2">Video coming soon</p>
      <p className="text-blue-100 text-sm max-w-md leading-relaxed">
        This short is in production. The full narrated script is below — every tactic in it
        is ready to use right now.
      </p>
      <span className="absolute bottom-3 right-3 bg-black/60 text-white text-xs font-semibold rounded px-2 py-1">
        {formatDuration(video.durationSec)}
      </span>
    </div>
  );
}

export default async function VideoPage({ params }: Props) {
  const { slug } = await params;
  const video = getVideoBySlug(slug);
  if (!video) notFound();

  const otherVideos = getAllVideos().filter(v => v.slug !== slug).slice(0, 3);

  // Schema.org VideoObject structured data for rich results.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: video.title,
    description: video.description,
    uploadDate: video.publishedAt,
    duration: iso8601Duration(video.durationSec),
    thumbnailUrl: video.youtubeId
      ? [`https://img.youtube.com/vi/${video.youtubeId}/hqdefault.jpg`]
      : ['/og-image.png'],
    ...(video.youtubeId
      ? {
          embedUrl: `https://www.youtube.com/embed/${video.youtubeId}`,
          contentUrl: `https://www.youtube.com/watch?v=${video.youtubeId}`,
        }
      : {}),
    publisher: {
      '@type': 'Organization',
      name: 'Settle In Peace',
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `/learn/videos/${video.slug}`,
    },
  };

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <AuthBackLink />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb */}
      <div className="max-w-3xl mx-auto px-4 pt-8">
        <nav className="text-sm text-zinc-500 dark:text-zinc-400">
          <Link href="/" className="hover:text-blue-600 dark:hover:text-blue-400">
            Home
          </Link>
          <span className="mx-2">/</span>
          <Link href="/learn" className="hover:text-blue-600 dark:hover:text-blue-400">
            Learn
          </Link>
          <span className="mx-2">/</span>
          <Link
            href="/learn/videos"
            className="hover:text-blue-600 dark:hover:text-blue-400"
          >
            Videos
          </Link>
        </nav>
      </div>

      {/* Video header */}
      <header className="max-w-3xl mx-auto px-4 pt-8 pb-6">
        <span className="inline-block text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 rounded-full px-3 py-1 mb-4">
          {video.category}
        </span>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-black dark:text-white mb-5">
          {video.title}
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed mb-6">
          {video.description}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-500 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800 pt-5">
          <span>{formatDate(video.publishedAt)}</span>
          <span>·</span>
          <span>{formatDuration(video.durationSec)} watch</span>
        </div>
      </header>

      {/* Embed / coming soon */}
      <div className="max-w-3xl mx-auto px-4 pb-10">
        <VideoEmbed video={video} />
      </div>

      {/* Related-tool CTA — the product funnel, deliberately prominent */}
      <section className="px-4 pb-12">
        <div className="max-w-3xl mx-auto bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-8 text-white shadow-xl">
          <p className="text-sm text-blue-200 font-semibold uppercase tracking-wide mb-2">
            The free tool from this video
          </p>
          <h2 className="text-2xl font-black mb-3">{video.relatedToolLabel}</h2>
          <p className="text-blue-100 leading-relaxed mb-6">
            The tactic in this video takes minutes when the tool does the heavy lifting.
            Free to use — no credit check, no obligation.
          </p>
          <Link
            href={video.relatedToolHref}
            className="inline-block px-8 py-3.5 bg-white text-blue-700 font-bold rounded-xl hover:bg-blue-50 transition-all shadow-lg"
          >
            Use the Free Tool →
          </Link>
        </div>
      </section>

      {/* Full transcript */}
      <article className="max-w-3xl mx-auto px-4 pb-16">
        <h2 className="text-2xl font-black text-black dark:text-white mb-6 mt-4">
          Full Transcript
        </h2>
        <div className="text-base">{video.transcript.map(renderBlock)}</div>

        {/* Disclaimer */}
        <div className="mt-12 p-5 bg-zinc-50 dark:bg-zinc-900 rounded-xl border border-zinc-100 dark:border-zinc-800">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            <strong className="text-zinc-600 dark:text-zinc-300">Disclaimer:</strong> This
            video and transcript are for educational purposes only and are not legal, tax,
            or financial advice. Results vary based on individual circumstances, and nothing
            here guarantees any credit score outcome. Consult a qualified professional
            before making financial decisions.
          </p>
        </div>
      </article>

      {/* More videos */}
      {otherVideos.length > 0 && (
        <section className="py-16 px-4 bg-white dark:bg-black border-t border-zinc-100 dark:border-zinc-900">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-black text-black dark:text-white">More Videos</h2>
              <Link
                href="/learn/videos"
                className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                View all →
              </Link>
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {otherVideos.map(rel => (
                <Link
                  key={rel.slug}
                  href={`/learn/videos/${rel.slug}`}
                  className="group flex flex-col bg-zinc-50 dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-6 hover:shadow-lg hover:-translate-y-0.5 transition-all"
                >
                  <span className="inline-block self-start text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 rounded-full px-2.5 py-0.5 mb-3">
                    {rel.category}
                  </span>
                  <h3 className="text-base font-bold text-black dark:text-white mb-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
                    {rel.title}
                  </h3>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed flex-1">
                    {rel.description}
                  </p>
                  <span className="text-xs text-zinc-400 mt-4">
                    {formatDuration(rel.durationSec)} watch
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

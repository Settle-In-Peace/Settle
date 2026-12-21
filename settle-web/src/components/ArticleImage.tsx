'use client';

import { useState } from 'react';

/**
 * Editorial hero image for a /learn article. Falls back to the legacy
 * gradient + category chip when the illustration doesn't exist yet
 * (e.g. a freshly published nightly article before its image run).
 */
export default function ArticleImage({
  slug,
  category,
  className = '',
  imgClassName = '',
}: {
  slug: string;
  category?: string;
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`bg-gradient-to-br from-blue-500 to-indigo-600 flex flex-col items-center justify-center ${className}`}
      >
        {category ? (
          <span className="inline-block text-xs font-semibold text-white bg-white/20 rounded-full px-3 py-1">
            {category}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/learn/${slug}.webp`}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${imgClassName}`}
      />
    </div>
  );
}

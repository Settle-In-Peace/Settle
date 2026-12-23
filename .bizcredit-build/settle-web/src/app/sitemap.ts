import type { MetadataRoute } from 'next';
import { getAllArticles } from '../content/articles';
import { STATES } from '../content/states';
import { getAllCitySlugs } from '../content/cities';
import { getAllVideos } from '../content/videos';
import { getCfpbGeneratedAt } from '../content/cfpb-stats';
import { COLLECTORS } from '../content/collectors';
import { API_URL } from '../lib/apiUrl';

const BASE = 'https://settleinpeace.com';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { path: '', priority: 1 },
    { path: '/assessment', priority: 0.9 },
    { path: '/register', priority: 0.9 },
    { path: '/learn', priority: 0.8 },
    { path: '/learn/videos', priority: 0.7 },
    { path: '/debt-relief', priority: 0.8 },
    { path: '/compare', priority: 0.8 },
    { path: '/calculators', priority: 0.8 },
    { path: '/debt-snapshot', priority: 0.8 },
    { path: '/debt-playbook', priority: 0.8 },
    { path: '/credit-disputes', priority: 0.8 },
    { path: '/credit-pulls', priority: 0.8 },
    { path: '/statute-of-limitations', priority: 0.8 },
    { path: '/collectors', priority: 0.8 },
    { path: '/relief-options', priority: 0.8 },
    { path: '/tools/eligibility-checker', priority: 0.8 },
    { path: '/providers', priority: 0.7 },
    { path: '/marketplace', priority: 0.7 },
    { path: '/business-credit', priority: 0.7 },
    { path: '/attorneys', priority: 0.7 },
    { path: '/coaching', priority: 0.7 },
    { path: '/daas', priority: 0.7 },
    { path: '/questions', priority: 0.7 },
    { path: '/roadmap', priority: 0.5 },
    { path: '/disclosures', priority: 0.3 },
    { path: '/privacy', priority: 0.3 },
    { path: '/privacy-app', priority: 0.3 },
    { path: '/refund', priority: 0.3 },
    { path: '/terms', priority: 0.3 },
  ].map((r) => ({
    url: `${BASE}${r.path}`,
    changeFrequency: 'weekly' as const,
    priority: r.priority,
  }));

  const articleRoutes: MetadataRoute.Sitemap = getAllArticles().map((a) => ({
    url: `${BASE}/learn/${a.slug}`,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  const videoRoutes: MetadataRoute.Sitemap = getAllVideos().map((v) => ({
    url: `${BASE}/learn/videos/${v.slug}`,
    lastModified: new Date(v.publishedAt),
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const debtReliefLastModified = new Date(getCfpbGeneratedAt());

  const stateRoutes: MetadataRoute.Sitemap = STATES.map((s) => ({
    url: `${BASE}/debt-relief/${s.slug}`,
    lastModified: debtReliefLastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  const cityRoutes: MetadataRoute.Sitemap = getAllCitySlugs().map(({ state, city }) => ({
    url: `${BASE}/debt-relief/${state}/${city}`,
    lastModified: debtReliefLastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  let attorneyRoutes: MetadataRoute.Sitemap = [];
  try {
    const res = await fetch(`${API_URL}/providers/directory`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const data = (await res.json()) as { items?: { slug?: string; updatedAt?: string }[] };
      attorneyRoutes = (data.items ?? [])
        .filter((a) => a.slug)
        .map((a) => ({
          url: `${BASE}/attorneys/${a.slug}`,
          lastModified: a.updatedAt ? new Date(a.updatedAt) : undefined,
          changeFrequency: 'weekly' as const,
          priority: 0.6,
        }));
    }
  } catch {
    // Directory fetch must never break the sitemap.
  }

  // Credit-pulls programmatic SEO: lender index + lender pages + state pages.
  // 50 states x ~90 lenders would be thousands of low-value URLs while data
  // is sparse — cap state pages at the 10 highest-population states per lender
  // until observation density justifies expansion (avoids thin-content signals).
  let creditPullRoutes: MetadataRoute.Sitemap = [];
  try {
    const res = await fetch(`${API_URL}/lender-pulls/directory`, { next: { revalidate: 3600 } });
    if (res.ok) {
      const lenders = (await res.json()) as { key: string }[];
      const TOP_STATES = ['ca', 'tx', 'fl', 'ny', 'pa', 'il', 'oh', 'ga', 'nc', 'mi'];
      creditPullRoutes = lenders.flatMap((l) => [
        { url: `${BASE}/credit-pulls/${l.key}`, changeFrequency: 'weekly' as const, priority: 0.7 },
        ...TOP_STATES.map((st) => ({
          url: `${BASE}/credit-pulls/${l.key}/${st}`,
          changeFrequency: 'weekly' as const,
          priority: 0.6,
        })),
      ]);
    }
  } catch {
    // sitemap must never fail because the API is unreachable
  }


  const solRoutes: MetadataRoute.Sitemap = STATES.map((st) => ({
    url: `${BASE}/statute-of-limitations/${st.slug}`,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  const collectorRoutes: MetadataRoute.Sitemap = COLLECTORS.map((c) => ({
    url: `${BASE}/collectors/${c.slug}`,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  return [...staticRoutes, ...articleRoutes, ...videoRoutes, ...stateRoutes, ...cityRoutes, ...attorneyRoutes, ...creditPullRoutes, ...solRoutes, ...collectorRoutes];
}

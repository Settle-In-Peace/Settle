'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { API_URL } from '@/lib/apiUrl';
import { getToken } from '@/lib/auth';

type ReferralMe = {
  code: string;
  link: string;
  stats: {
    clicks: number;
    signedUp: number;
    activated: number;
  };
};

export default function ReferralsPage() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<ReferralMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const storedToken = getToken();
    setToken(storedToken);
    if (!storedToken) {
      setLoading(false);
      return;
    }
    fetch(`${API_URL}/referrals/me`, {
      headers: { Authorization: `Bearer ${storedToken}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Could not load your referral link (${res.status})`);
        setData(await res.json());
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your referral link'))
      .finally(() => setLoading(false));
  }, []);

  async function copyLink() {
    if (!data?.link) return;
    try {
      await navigator.clipboard.writeText(data.link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Copy failed — select the link and copy it manually.');
    }
  }

  if (!token && !loading) {
    return (
      <main className="min-h-screen bg-zinc-950 px-6 py-16 text-zinc-100">
        <div className="mx-auto max-w-xl rounded-3xl border border-blue-900/60 bg-gradient-to-br from-blue-950/80 to-zinc-900 p-8 text-center shadow-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-blue-300">Refer a friend</p>
          <h1 className="mt-3 text-3xl font-bold">Sign in to get your personal link</h1>
          <p className="mt-3 text-zinc-300">Your referral link lives in your free member workspace.</p>
          <Link href="/login?next=/referrals" className="mt-6 inline-block rounded-xl bg-blue-500 px-6 py-3 font-semibold text-white hover:bg-blue-400">
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-8 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <section className="overflow-hidden rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-700 via-blue-900 to-zinc-950 text-white shadow-xl dark:border-blue-900/70">
          <div className="grid gap-8 p-8 sm:p-10 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.25em] text-blue-200">Refer a friend</p>
              <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
                Help someone you know find the free tools.
              </h1>
              <p className="mt-4 max-w-2xl text-blue-100">
                If someone you know is stressed about debt or confused by their credit report, your link
                brings them to Settle In Peace&apos;s free self-service tools. Sharing is the honor system:
                it helps a free product reach the next person who needs it.
              </p>
              <p className="mt-3 max-w-2xl text-sm text-blue-200/90">
                There is no cash reward, bounty, or credit outcome promise today. Premium member perks may
                come later; if they do, they will be product features explained plainly — never a promise
                about anyone&apos;s credit results.
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
              <p className="text-sm font-semibold text-blue-100">Your personal link</p>
              {loading ? (
                <div className="mt-4 h-12 animate-pulse rounded-xl bg-white/10" />
              ) : data ? (
                <>
                  <div className="mt-3 select-all break-all rounded-xl bg-zinc-950/70 px-4 py-3 font-mono text-sm text-blue-100">
                    {data.link}
                  </div>
                  <button
                    type="button"
                    onClick={copyLink}
                    className="mt-4 w-full rounded-xl bg-white px-4 py-3 font-semibold text-blue-900 hover:bg-blue-50"
                  >
                    {copied ? 'Copied' : 'Copy link'}
                  </button>
                </>
              ) : (
                <p className="mt-3 text-sm text-red-100">{error || 'Your link is not available yet.'}</p>
              )}
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Link clicks</p>
            <p className="mt-2 text-3xl font-bold">{data?.stats.clicks ?? '—'}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Friends signed up</p>
            <p className="mt-2 text-3xl font-bold">{data?.stats.signedUp ?? '—'}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">First report imported</p>
            <p className="mt-2 text-3xl font-bold">{data?.stats.activated ?? '—'}</p>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-xl font-semibold">How sharing works</h2>
          <ol className="mt-4 grid gap-4 text-sm text-zinc-600 dark:text-zinc-300 sm:grid-cols-3">
            <li><span className="font-semibold text-blue-600 dark:text-blue-400">1.</span> Send your link privately to someone you know who asked for help or is trying to understand their options.</li>
            <li><span className="font-semibold text-blue-600 dark:text-blue-400">2.</span> They create a free account and choose what to do next — every tool is consumer-directed.</li>
            <li><span className="font-semibold text-blue-600 dark:text-blue-400">3.</span> You see simple counts here. You never see their report, debts, score, account details, or private activity.</li>
          </ol>
          <p className="mt-5 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            Please do not post misleading claims or pressure anyone. Settle In Peace provides software and
            education, not legal or financial advice, and no one can promise a score increase, deletion,
            approval, or other credit outcome.
          </p>
        </section>
      </div>
    </main>
  );
}

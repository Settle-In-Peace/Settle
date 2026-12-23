'use client';

import { useState } from 'react';
import { API_URL } from '../lib/apiUrl';

function errorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const message = (data as { message?: unknown }).message;
    if (Array.isArray(message) && message.length) return String(message[0]);
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

/**
 * Owner-mandated site-wide feedback entry point: vertical left-edge tab that
 * opens a private contact form. Homepage feedback is emailed to the project
 * inbox by the API — it is not posted to the public roadmap.
 */
export default function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 10) {
      setError('Please include at least 10 characters so we understand the feedback.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: { name?: string; email?: string; message: string } = {
        message: trimmedMessage,
      };
      if (name.trim()) payload.name = name.trim();
      if (email.trim()) payload.email = email.trim();

      const res = await fetch(`${API_URL}/feedback/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(errorMessage(data, 'Could not send feedback. Please try again.'));
      }
      setDone(true);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function close() {
    setOpen(false);
    setError('');
    if (done) {
      setDone(false);
      setName('');
      setEmail('');
    }
  }

  return (
    <>
      {/* hidden below sm: on phone-width viewports the fixed tab overlies
          body copy and CTAs (verified in mobile audit 2026-12-17) — the
          conversion cost outweighs feedback volume from mobile. */}
      <button
        type="button"
        aria-label="Give feedback"
        aria-expanded={open}
        aria-controls="feedback-panel"
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-24 left-0 z-40 hidden rounded-r-lg bg-slate-800 px-2 py-3 text-xs font-semibold text-emerald-300 shadow-lg transition hover:bg-slate-700 [writing-mode:vertical-rl] sm:block"
      >
        Feedback
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={close}
        >
          <div
            id="feedback-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-title"
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {done ? (
              <div className="text-center">
                <p className="text-lg font-semibold text-emerald-300">Thanks — we got it.</p>
                <p className="mt-2 text-sm text-slate-400">
                  We read every message. If you left an email, we can follow up there.
                </p>
                <button
                  type="button"
                  onClick={close}
                  className="mt-5 rounded-lg bg-slate-700 px-5 py-2 text-sm font-medium text-slate-100 transition hover:bg-slate-600"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 id="feedback-title" className="text-lg font-semibold text-slate-100">
                      Questions or feedback?
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">We read everything.</p>
                  </div>
                  <button
                    type="button"
                    onClick={close}
                    aria-label="Close feedback form"
                    className="rounded-md px-2 py-1 text-xl leading-none text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
                  >
                    ×
                  </button>
                </div>

                <div>
                  <label htmlFor="feedback-name" className="mb-1 block text-xs font-medium text-slate-400">
                    Name <span className="text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="feedback-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    autoComplete="name"
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                    placeholder="Your name"
                  />
                </div>

                <div>
                  <label htmlFor="feedback-email" className="mb-1 block text-xs font-medium text-slate-400">
                    Email <span className="text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="feedback-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                    placeholder="you@example.com"
                  />
                </div>

                <div>
                  <label htmlFor="feedback-message" className="mb-1 block text-xs font-medium text-slate-400">
                    Message
                  </label>
                  <textarea
                    id="feedback-message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    maxLength={4000}
                    required
                    className="w-full resize-none rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                    placeholder="Tell us what worked, what was confusing, or what you need."
                  />
                </div>

                {error && <p className="text-sm text-red-400">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? 'Sending…' : 'Send feedback'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

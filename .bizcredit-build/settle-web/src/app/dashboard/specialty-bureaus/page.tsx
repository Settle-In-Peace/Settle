'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAuthenticatedApi } from '@/lib/api';
import { EmailVerificationPrompt } from '@/components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequired } from '@/lib/emailVerification';

interface BureauDef {
  key: string;
  name: string;
  whatTheyTrack: string;
  whyItMatters: string;
  freeze: { phone?: string; online?: string; mailName: string; mailStreet: string; mailCityStateZip: string; note: string };
  disclosure: { phone?: string; online?: string; note: string };
  dispute: { mailName: string; mailStreet: string; mailCityStateZip: string; online?: string; note: string };
  status: {
    frozen: boolean;
    disclosureRequestedAt: string | null;
    disclosureReceivedAt: string | null;
    disputeSentAt: string | null;
    notes: string | null;
  };
}

interface LetterResult {
  recipientLines: string[];
  body: string;
  error?: string;
}

export default function SpecialtyBureausPage() {
  const [catalog, setCatalog] = useState<BureauDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [open, setOpen] = useState<string>('');
  const [letterFor, setLetterFor] = useState<{ bureau: string; kind: 'dispute' | 'disclosure' } | null>(null);
  const [letter, setLetter] = useState<LetterResult | null>(null);
  const [form, setForm] = useState({ fullName: '', street: '', cityStateZip: '', ssnLast4: '', dob: '', items: [{ description: '', reason: '' }] });
  const [busy, setBusy] = useState(false);
  const [mailBusy, setMailBusy] = useState(false);
  const [mailQuote, setMailQuote] = useState<{ totalCents: number; disclosure: string; acceptingOrders: boolean } | null>(null);
  const [mailDone, setMailDone] = useState('');

  async function refresh() {
    const api = getAuthenticatedApi();
    const data = await api<BureauDef[]>('/specialty-bureaus/catalog');
    setCatalog(data);
  }

  useEffect(() => {
    refresh()
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('sprint_mail') === 'success') {
        setMailDone('Payment received — your letter is being printed and mailed USPS Certified. Tracking appears under Sprint Mail orders.');
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, []);


  function handleActionError(err: unknown, fallback: string) {
    if (isEmailVerificationRequired(err)) {
      announceEmailVerificationRequired();
      setVerificationRequired(true);
      setError('');
      return;
    }
    setError(err instanceof Error ? err.message : fallback);
  }

  async function updateStatus(bureau: string, patch: Record<string, unknown>) {
    const api = getAuthenticatedApi();
    await api(`/specialty-bureaus/${bureau}/status`, { method: 'PUT', body: JSON.stringify(patch) });
    await refresh();
  }

  async function generateLetter() {
    if (!letterFor) return;
    setBusy(true);
    setVerificationRequired(false);
    try {
      const api = getAuthenticatedApi();
      const payload: Record<string, unknown> = {
        fullName: form.fullName,
        street: form.street,
        cityStateZip: form.cityStateZip,
        ssnLast4: form.ssnLast4 || undefined,
        dob: form.dob || undefined,
      };
      if (letterFor.kind === 'dispute') {
        payload.items = form.items.filter((i) => i.description.trim() && i.reason.trim());
      }
      const res = await api<LetterResult>(`/specialty-bureaus/${letterFor.bureau}/${letterFor.kind}-letter`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if ((res as any).error) {
        alert((res as any).error);
        return;
      }
      setLetter(res);
    } catch (err) {
      handleActionError(err, String(err));
    } finally {
      setBusy(false);
    }
  }

  function printLetter() {
    if (!letter) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><head><title>Letter</title><style>body{font-family:Georgia,serif;max-width:700px;margin:40px auto;line-height:1.6;font-size:14px}pre{white-space:pre-wrap;font-family:inherit}</style></head><body><pre>${letter.body.replace(/</g, '&lt;')}</pre><script>window.print()</script></body></html>`);
    w.document.close();
  }

  function mailPayload() {
    if (!letter) return null;
    const [name, street, cityStateZip] = letter.recipientLines;
    return {
      letters: [{
        body: letter.body,
        recipientLabel: name,
        recipient: { company: name, addressLine1: street, cityStateZip },
      }],
      sender: { name: form.fullName, addressLine1: form.street, cityStateZip: form.cityStateZip },
      returnPath: '/dashboard/specialty-bureaus',
    };
  }

  async function quoteCertifiedMail() {
    const payload = mailPayload();
    if (!payload) return;
    setMailBusy(true);
    setVerificationRequired(false);
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ totalCents: number; disclosure: string; acceptingOrders: boolean }>('/sprint-mail/standalone-quote', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMailQuote(res);
    } catch (err) {
      handleActionError(err, String(err));
    } finally {
      setMailBusy(false);
    }
  }

  async function sendCertifiedMail() {
    const payload = mailPayload();
    if (!payload) return;
    setMailBusy(true);
    setVerificationRequired(false);
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ url: string }>('/sprint-mail/standalone-checkout', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      window.location.href = res.url;
    } catch (err) {
      handleActionError(err, String(err));
      setMailBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <nav className="text-xs text-zinc-500"><Link href="/dashboard" className="hover:text-blue-600">Dashboard</Link> / Specialty Bureaus</nav>
      <h1 className="mt-2 text-2xl font-bold text-zinc-950">Beyond the big 3 — specialty consumer reports</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
        LexisNexis, ChexSystems, Innovis, SageStream, and CoreLogic are FCRA-regulated consumer reporting agencies that track data the big-3 bureaus don&rsquo;t —
        bank account history, public records, insurance claims, tenant files. You have the same rights here: a free file every 12 months, accuracy disputes, and security freezes.
      </p>
      <p className="mt-2 max-w-2xl text-xs leading-5 text-zinc-500">
        Settle generates letter drafts for you to review — print and mail them yourself free, or have Sprint Mail print and send them USPS Certified at your direction. Either way you review every word first, and no correction or deletion is ever promised.
      </p>

      {verificationRequired ? <div className="mt-4"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div> : null}
      {mailDone ? <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{mailDone}</p> : null}
      {loading ? <p className="mt-8 text-sm text-zinc-500">Loading…</p> : null}
      {error ? <p className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      <div className="mt-6 space-y-4">
        {catalog.map((b) => (
          <section key={b.key} className="rounded-xl border border-zinc-200 bg-white shadow-sm">
            <button onClick={() => setOpen(open === b.key ? '' : b.key)} className="flex w-full items-center justify-between px-5 py-4 text-left">
              <div>
                <p className="font-bold text-zinc-900">{b.name}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {b.status.frozen ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-800">frozen</span> : null}
                  {b.status.disclosureRequestedAt ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">file requested</span> : null}
                  {b.status.disclosureReceivedAt ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">file received</span> : null}
                  {b.status.disputeSentAt ? <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-800">dispute sent</span> : null}
                </div>
              </div>
              <span className="text-zinc-400">{open === b.key ? '−' : '+'}</span>
            </button>

            {open === b.key ? (
              <div className="space-y-5 border-t border-zinc-100 px-5 py-5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">What they track</h3>
                  <p className="mt-1 text-sm leading-6 text-zinc-700">{b.whatTheyTrack}</p>
                  <p className="mt-2 text-sm leading-6 text-zinc-700"><span className="font-semibold">Why it matters:</span> {b.whyItMatters}</p>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-lg border border-zinc-200 p-3">
                    <h4 className="text-xs font-bold uppercase text-zinc-600">1 · Get your file</h4>
                    <p className="mt-1 text-xs leading-5 text-zinc-600">{b.disclosure.note}</p>
                    {b.disclosure.phone ? <p className="mt-1 text-xs font-semibold text-zinc-800">{b.disclosure.phone}</p> : null}
                    {b.disclosure.online ? (
                      <a href={b.disclosure.online} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs font-semibold text-blue-700 hover:underline">Request online →</a>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {!b.status.disclosureRequestedAt ? (
                        <button onClick={() => updateStatus(b.key, { disclosureRequested: true })} className="rounded bg-zinc-100 px-2 py-1 text-[10px] font-bold text-zinc-700 hover:bg-zinc-200">Mark requested</button>
                      ) : !b.status.disclosureReceivedAt ? (
                        <button onClick={() => updateStatus(b.key, { disclosureReceived: true })} className="rounded bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-200">Mark received</button>
                      ) : null}
                      <button onClick={() => { setLetterFor({ bureau: b.key, kind: 'disclosure' }); setLetter(null); }} className="rounded bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-800 hover:bg-blue-200">Request letter</button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200 p-3">
                    <h4 className="text-xs font-bold uppercase text-zinc-600">2 · Freeze</h4>
                    <p className="mt-1 text-xs leading-5 text-zinc-600">{b.freeze.note}</p>
                    {b.freeze.phone ? <p className="mt-1 text-xs font-semibold text-zinc-800">{b.freeze.phone}</p> : null}
                    {b.freeze.online ? (
                      <a href={b.freeze.online} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs font-semibold text-blue-700 hover:underline">Freeze online →</a>
                    ) : null}
                    <div className="mt-1 text-[10px] leading-4 text-zinc-500">By mail: {b.freeze.mailName}, {b.freeze.mailStreet}, {b.freeze.mailCityStateZip}</div>
                    <button
                      onClick={() => updateStatus(b.key, { frozen: !b.status.frozen })}
                      className={`mt-2 rounded px-2 py-1 text-[10px] font-bold ${b.status.frozen ? 'bg-sky-600 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}`}
                    >
                      {b.status.frozen ? 'Frozen — unmark' : 'Mark frozen'}
                    </button>
                  </div>

                  <div className="rounded-lg border border-zinc-200 p-3">
                    <h4 className="text-xs font-bold uppercase text-zinc-600">3 · Dispute errors</h4>
                    <p className="mt-1 text-xs leading-5 text-zinc-600">{b.dispute.note}</p>
                    {b.dispute.online ? (
                      <a href={b.dispute.online} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs font-semibold text-blue-700 hover:underline">Dispute online →</a>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1">
                      <button onClick={() => { setLetterFor({ bureau: b.key, kind: 'dispute' }); setLetter(null); }} className="rounded bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-800 hover:bg-blue-200">Dispute letter</button>
                      {!b.status.disputeSentAt ? (
                        <button onClick={() => updateStatus(b.key, { disputeSent: true })} className="rounded bg-zinc-100 px-2 py-1 text-[10px] font-bold text-zinc-700 hover:bg-zinc-200">Mark sent</button>
                      ) : null}
                    </div>
                  </div>
                </div>

                {letterFor?.bureau === b.key ? (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                    <h4 className="text-sm font-bold text-blue-950">
                      {letterFor.kind === 'dispute' ? 'Dispute letter draft' : 'File-request letter draft'} — {b.name}
                    </h4>
                    {!letter ? (
                      <div className="mt-3 space-y-2">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Full legal name" className="rounded border border-zinc-300 px-3 py-2 text-sm" />
                          <input value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} placeholder="Street address" className="rounded border border-zinc-300 px-3 py-2 text-sm" />
                          <input value={form.cityStateZip} onChange={(e) => setForm({ ...form, cityStateZip: e.target.value })} placeholder="City, State ZIP" className="rounded border border-zinc-300 px-3 py-2 text-sm" />
                          <input value={form.ssnLast4} onChange={(e) => setForm({ ...form, ssnLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="SSN last 4 (optional)" className="rounded border border-zinc-300 px-3 py-2 text-sm" />
                        </div>
                        {letterFor.kind === 'dispute' ? (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-zinc-700">Items you are disputing (exactly as they appear on your file):</p>
                            {form.items.map((it, idx) => (
                              <div key={idx} className="grid gap-2 sm:grid-cols-2">
                                <input
                                  value={it.description}
                                  onChange={(e) => {
                                    const items = [...form.items];
                                    items[idx] = { ...items[idx], description: e.target.value };
                                    setForm({ ...form, items });
                                  }}
                                  placeholder={`Item ${idx + 1} — e.g. "Account closed 03/2024, unpaid overdraft $214"`}
                                  className="rounded border border-zinc-300 px-3 py-2 text-sm"
                                />
                                <input
                                  value={it.reason}
                                  onChange={(e) => {
                                    const items = [...form.items];
                                    items[idx] = { ...items[idx], reason: e.target.value };
                                    setForm({ ...form, items });
                                  }}
                                  placeholder="Why it is inaccurate"
                                  className="rounded border border-zinc-300 px-3 py-2 text-sm"
                                />
                              </div>
                            ))}
                            <button
                              onClick={() => setForm({ ...form, items: [...form.items, { description: '', reason: '' }] })}
                              className="text-xs font-bold text-blue-700 hover:underline"
                            >
                              + Add another item
                            </button>
                          </div>
                        ) : null}
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={generateLetter}
                            disabled={busy || !form.fullName || !form.street || !form.cityStateZip}
                            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {busy ? 'Generating…' : 'Generate letter'}
                          </button>
                          <button onClick={() => setLetterFor(null)} className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-bold text-zinc-600 hover:bg-zinc-200">Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3">
                        <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-white p-4 text-xs leading-5 text-zinc-800">{letter.body}</pre>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button onClick={printLetter} className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-bold text-white hover:bg-zinc-700">Print / save PDF — free</button>
                          <button onClick={() => setLetter(null)} className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-bold text-zinc-600 hover:bg-zinc-200">Edit details</button>
                          {!mailQuote ? (
                            <button onClick={quoteCertifiedMail} disabled={mailBusy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                              {mailBusy ? 'Checking…' : 'We print & mail it USPS Certified →'}
                            </button>
                          ) : null}
                        </div>
                        {mailQuote ? (
                          <div className="mt-3 rounded-lg border border-blue-200 bg-white p-3">
                            <p className="text-sm font-bold text-zinc-900">
                              Sprint Mail — ${(mailQuote.totalCents / 100).toFixed(2)} · printed, sealed, and mailed USPS Certified with tracking
                            </p>
                            <p className="mt-1 text-[11px] leading-4 text-zinc-500">{mailQuote.disclosure}</p>
                            <div className="mt-2 flex gap-2">
                              {mailQuote.acceptingOrders ? (
                                <button onClick={sendCertifiedMail} disabled={mailBusy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                                  {mailBusy ? 'Redirecting…' : 'Pay & send certified'}
                                </button>
                              ) : (
                                <p className="text-xs font-semibold text-amber-700">Certified send is not taking orders yet — print and mail it yourself for now, it is free.</p>
                              )}
                              <button onClick={() => setMailQuote(null)} className="rounded-lg bg-zinc-100 px-3 py-2 text-xs font-bold text-zinc-600 hover:bg-zinc-200">Back</button>
                            </div>
                          </div>
                        ) : null}
                        <p className="mt-2 text-[11px] leading-4 text-zinc-500">
                          Review every word before sending — you sign and send this letter yourself. Mail it USPS Certified with return receipt from any post office and keep the receipt; include copies (never originals) of your ID and proof of address.
                        </p>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        ))}
      </div>
    </main>
  );
}

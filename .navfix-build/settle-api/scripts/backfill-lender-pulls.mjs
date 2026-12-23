/**
 * Backfill lender_pull_observations from already-imported reports' bureau_data.
 * Idempotent: provenance hash dedupes re-runs. Run from repo root:
 *   node scripts/backfill-lender-pulls.mjs
 * Uses DATABASE_URL from env or the oracle box .env is NOT needed — pass it:
 *   DATABASE_URL=... node scripts/backfill-lender-pulls.mjs
 */
import { createRequire } from 'module';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pg = require('pg');
const { normalizeLender, fallbackKey } = require(path.join(__dirname, '../dist/lender-pulls/lender-normalizer.js'));

const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL required'); process.exit(1); }

function normBureau(raw) {
  const v = (raw || '').trim().toLowerCase();
  if (v.startsWith('equifax') || v === 'eq') return 'equifax';
  if (v.startsWith('experian') || v === 'ex') return 'experian';
  if (v.startsWith('transunion') || v === 'tu') return 'transunion';
  return null;
}
function parseDateish(raw) {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const m = raw.match(/(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();

const res = await client.query(
  `SELECT id, bureau_data FROM report_imports WHERE bureau_data IS NOT NULL AND bureau_data ? 'inquiries' ORDER BY created_at DESC`,
);
console.log(`scanning ${res.rows.length} imports with bureau_data`);

let inserted = 0, dupes = 0, unmatched = new Map(), matched = 0, totalInq = 0;
for (const row of res.rows) {
  const bd = row.bureau_data || {};
  const inquiries = Array.isArray(bd.inquiries) ? bd.inquiries : [];
  const addresses = bd.personalInfo?.addresses || [];
  const state = ((addresses.find((a) => a.current && a.state) || addresses.find((a) => a.state))?.state || '').trim().toUpperCase() || null;

  for (const inq of inquiries) {
    totalInq++;
    const bureau = normBureau(inq.bureau);
    const raw = (inq.creditor || '').trim();
    if (!bureau || !raw) continue;
    const lender = normalizeLender(raw);
    const key = lender?.key || fallbackKey(raw);
    if (!lender) unmatched.set(raw, (unmatched.get(raw) || 0) + 1);
    else matched++;
    const date = parseDateish(inq.date);
    const hash = crypto.createHash('sha256').update(`${row.id}|${raw}|${bureau}|${date || ''}`).digest('hex');
    try {
      const r = await client.query(
        `INSERT INTO lender_pull_observations (creditor_raw, creditor_key, bureau, state, inquiry_date, source, confidence, provenance_hash)
         VALUES ($1,$2,$3,$4,$5,'report_import','high',$6) ON CONFLICT DO NOTHING`,
        [raw.slice(0, 255), key, bureau, state, date, hash],
      );
      if (r.rowCount) inserted++; else dupes++;
    } catch (err) {
      console.error('insert error:', err.message.slice(0, 100));
    }
  }
}
console.log(`done: ${inserted} inserted, ${dupes} dupes skipped, ${totalInq} inquiries scanned, ${matched} matched canonical`);
const top = [...unmatched.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
if (top.length) console.log('top UNMATCHED creditor strings (add to normalizer):', JSON.stringify(top));
await client.end();

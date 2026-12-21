#!/usr/bin/env node
/**
 * Article image generator — ensures every article in articles.ts has an
 * editorial illustration at settle-web/public/learn/<slug>.webp.
 *
 * Runs after generate-article.mjs in the nightly cron. Generates only for
 * articles missing an image (idempotent, cheap). Style is locked to the
 * navy/emerald editorial set established 2026-12-21 — see specs in git
 * history (learn: editorial illustrations commit).
 *
 * Env: OPENAI_API_KEY (falls back to ~/.config/devin/.env)
 * Deps: python3 + PIL at the shared fleet venv for webp compression.
 *
 * Usage: node generate-article-images.mjs [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ARTICLES_TS = path.join(REPO, 'settle-web/src/content/articles.ts');
const OUT_DIR = path.join(REPO, 'settle-web/public/learn');
const DRY = process.argv.includes('--dry-run');

const VENV_PY = '/Volumes/Os_Sites/Prime/tools/.venv/bin/python3';

const STYLE =
  'flat modern vector editorial illustration, deep navy blue #1e3a8a background shapes, ' +
  'emerald green #10b981 and white accents, soft geometric forms, subtle grain texture, ' +
  'premium fintech editorial aesthetic like Stripe or Mercury blog art, wide balanced ' +
  'composition, no text, no words, no letters, no numbers, no watermark';

function loadKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  const p = path.join(os.homedir(), '.config/devin/.env');
  if (fs.existsSync(p)) {
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      if (line.startsWith('OPENAI_API_KEY=')) return line.slice('OPENAI_API_KEY='.length).trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return null;
}

function slugsAndTitles() {
  const src = fs.readFileSync(ARTICLES_TS, 'utf8');
  const out = [];
  for (const m of src.matchAll(/slug:\s*'([^']+)'/g)) {
    const seg = src.slice(m.index, m.index + 2500);
    const t = seg.match(/title:\s*'((?:[^'\\]|\\.)*)'/);
    out.push({ slug: m[1], title: t ? t[1] : m[1] });
  }
  return out;
}

function genImage(prompt, key) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ model: 'gpt-image-2', prompt, size: '1536x1024', n: 1 });
    const req = https.request(
      { hostname: 'api.openai.com', path: '/v1/images/generations', method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } },
      res => {
        let buf = '';
        res.on('data', c => (buf += c));
        res.on('end', () => {
          try {
            const d = JSON.parse(buf);
            if (d.data && d.data[0] && d.data[0].b64_json) resolve(Buffer.from(d.data[0].b64_json, 'base64'));
            else reject(new Error(buf.slice(0, 200)));
          } catch (e) { reject(e); }
        });
      }
    );
    req.on('error', reject);
    req.end(body);
  });
}

async function main() {
  const key = loadKey();
  if (!key) { console.error('no OPENAI_API_KEY — skipping'); process.exit(0); }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const missing = slugsAndTitles().filter(a => !fs.existsSync(path.join(OUT_DIR, `${a.slug}.webp`)));
  if (!missing.length) { console.log('all articles have images'); return; }
  console.log(`${missing.length} article(s) missing images`);
  if (DRY) { console.log(missing.map(m => m.slug).join('\n')); return; }

  for (const a of missing) {
    const prompt = `editorial spot illustration for a finance education article titled "${a.title}", ${STYLE}`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const png = await genImage(prompt, key);
        const tmp = path.join(os.tmpdir(), `${a.slug}.png`);
        fs.writeFileSync(tmp, png);
        execFileSync(VENV_PY, ['-c',
          `from PIL import Image; im=Image.open(${JSON.stringify(tmp)}).convert('RGB'); ` +
          `im.save(${JSON.stringify(path.join(OUT_DIR, a.slug + '.webp'))},'WEBP',quality=82,method=6)`]);
        fs.unlinkSync(tmp);
        console.log(`${a.slug}: image written`);
        break;
      } catch (e) {
        console.error(`${a.slug}: attempt ${attempt} failed — ${String(e).slice(0, 120)}`);
        if (attempt === 3) console.error(`${a.slug}: GIVING UP (card falls back to gradient)`);
        else await new Promise(r => setTimeout(r, 5000 * attempt));
      }
    }
  }
}
main();

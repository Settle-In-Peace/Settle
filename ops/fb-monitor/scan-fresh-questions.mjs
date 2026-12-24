// FB group question monitor — scans joined SIP-target groups for FRESH debtor questions
// (last ~48h), filtering out spam/promo. Output: JSON digest for review + drafting.
// Read-only. Run manually or via cron. Requires valid /tmp/fbposter/fb-cookies.json.
import { createRequire } from 'module';
const require = createRequire('/Users/obdulreid/Sites/Prime/node_modules/');
const { chromium } = require('playwright-core');
import fs from 'fs';
const BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const COOKIE_FILE = '/tmp/fbposter/fb-cookies.json';
const OUT = '/Volumes/Os_Sites/Settle/ops/fb-monitor/latest-scan.json';

const GROUPS = [
  { key: 'lawsuit-self-defense-14k', url: 'https://www.facebook.com/groups/778226583389678/', weight: 3 },
  { key: 'settlement-info-40k', url: 'https://www.facebook.com/groups/451399275211378/', weight: 3 },
  { key: 'us-debt-help-26k', url: 'https://www.facebook.com/groups/help.with.debt/', weight: 2 },
  { key: 'debt-tips-7k', url: 'https://www.facebook.com/groups/Debthelpandtips/', weight: 2 },
  { key: 'credit-repair-15k', url: 'https://www.facebook.com/groups/1576308712591510/', weight: 2 },
  { key: 'out-of-debt-16k', url: 'https://www.facebook.com/groups/103106592960/', weight: 1 },
];

// question signals: debtor asking for help in their own words
const QUESTION_RE = /\b(what do i|what should i|can they|am i|do i have|how do i|is it too late|any advice|need help|don't know what|wage garnish|being sued|summons|court date|validate|statute of limitations|settle|collections? agency|debt buyer|law firm|sheriff|judgment)\b/i;
// spam signals: promo posts, AI motivation, link-drops
const SPAM_RE = /\b(dm me|whatsapp|telegram|crypto|forex|investment platform|i made \$|testimony|blank atm|credit score boost in|primary tradeline|cpn|meta verified)\b/i;
const FRESH_RE = /(\b\d+\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b|just now|yesterday|a day ago|1d|\ban hour ago\b)/i;

const cookies = JSON.parse(fs.readFileSync(COOKIE_FILE, 'utf8')).map(c => ({ ...c, sameSite: 'Lax' }));
const browser = await chromium.launch({ executablePath: BRAVE, headless: false, args: ['--disable-blink-features=AutomationControlled'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addCookies(cookies);
const page = await ctx.newPage();

const digest = { scannedAt: new Date().toISOString(), groups: {} };
for (const g of GROUPS) {
  try {
    await page.goto(g.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(6000);
    await page.keyboard.press('Escape');
    for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 1300); await page.waitForTimeout(1600); }
    const posts = await page.evaluate(() => {
      const arts = [...document.querySelectorAll('div[role="article"]')];
      return arts.slice(0, 12).map(a => {
        const txt = (a.innerText || '').replace(/\s+/g, ' ').trim();
        const pl = [...a.querySelectorAll('a[href]')].map(l => l.href)
          .find(h => /\/groups\/[^/]+\/(posts|permalink)\//.test(h) && !h.includes('comment_id'));
        return {
          text: txt.slice(0, 600),
          link: pl ? pl.split('?')[0] : null,
          commentOff: /commenting has been turned off/i.test(txt),
        };
      }).filter(p => p.text.length > 50);
    });
    const fresh = posts.filter(p =>
      !p.commentOff && QUESTION_RE.test(p.text) && !SPAM_RE.test(p.text) && FRESH_RE.test(p.text)
    );
    digest.groups[g.key] = { weight: g.weight, totalScanned: posts.length, freshQuestions: fresh };
    console.log(`${g.key}: ${posts.length} scanned, ${fresh.length} fresh questions`);
    await page.waitForTimeout(5000);
  } catch (e) {
    digest.groups[g.key] = { error: e.message?.slice(0, 150) };
    console.log(`${g.key}: ERR ${e.message?.slice(0, 80)}`);
  }
}
fs.writeFileSync(OUT, JSON.stringify(digest, null, 1));
await browser.close();
console.log('MONITOR SCAN DONE ->', OUT);

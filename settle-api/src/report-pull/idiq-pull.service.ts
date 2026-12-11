import { Injectable, Logger, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import axios, { AxiosInstance, AxiosResponse } from 'axios';

/**
 * Credentialed credit-report pull from the IdentityIQ member portal.
 *
 * The consumer explicitly authorizes a one-time access with their own
 * member credentials (industry-standard practice for credit-repair import).
 * Security contract — do not weaken:
 *  - the password exists only in request-scope memory, is never logged,
 *    never persisted, never written to any table, queue, or file;
 *  - the raw report text is held in memory only for parsing — the
 *    report-import pipeline stores parsed tradelines only.
 *
 * HTTP-first: the portal is classic ASP.NET WebForms. If the HTML proves
 * too dynamic for plain HTTP, the fallback is an operator/browser pull —
 * but the login form itself carries no captcha, so this path is expected
 * to work for standard accounts.
 */

const LOGIN_URL = 'https://member.identityiq.com/login.aspx';
const BASE = 'https://member.identityiq.com';
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const REPORT_LINK = /report|credit.?score|3.?bureau|tri.?merge|scores?/i;
const NAV_SKIP = /logout|sign.?out|profile|settings|support|contact|privacy|terms|javascript|#|mailto/i;

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(tr|p|div|table|h\d|li)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#\d+;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractHidden(html: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const re = /<input[^>]+type="hidden"[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const name = tag.match(/name="([^"]+)"/i)?.[1];
    const value = tag.match(/value="([^"]*)"/i)?.[1] ?? '';
    if (name) fields[name] = value;
  }
  return fields;
}

function extractLinks(html: string): { href: string; text: string }[] {
  const links: { href: string; text: string }[] = [];
  const re = /<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = m[2].replace(/<[^>]+>/g, '').trim().slice(0, 80);
    links.push({ href: m[1], text });
  }
  return links;
}

@Injectable()
export class IdiqPullService {
  private readonly logger = new Logger(IdiqPullService.name);

  private client(): { http: AxiosInstance; cookies: Map<string, string> } {
    const cookies = new Map<string, string>();
    const http = axios.create({
      timeout: 20000,
      maxRedirects: 0, // manual — WebForms uses 302s we must carry cookies across
      validateStatus: () => true,
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    });
    http.interceptors.request.use((cfg) => {
      if (cookies.size) {
        cfg.headers.set('Cookie', [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; '));
      }
      return cfg;
    });
    http.interceptors.response.use((res) => {
      const setCookies = res.headers['set-cookie'];
      if (Array.isArray(setCookies)) {
        for (const sc of setCookies) {
          const pair = sc.split(';')[0];
          const eq = pair.indexOf('=');
          if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
        }
      }
      return res;
    });
    return { http, cookies };
  }

  private async follow(http: AxiosInstance, res: AxiosResponse, depth = 0): Promise<AxiosResponse> {
    if (depth > 5) return res;
    if ([301, 302, 303, 307].includes(res.status)) {
      const loc = res.headers['location'];
      if (!loc) return res;
      const url = loc.startsWith('http') ? loc : `${BASE}${loc.startsWith('/') ? '' : '/'}${loc}`;
      const next = await http.get(url);
      return this.follow(http, next, depth + 1);
    }
    return res;
  }

  /**
   * Pull the member's credit-report text using their own one-time credentials.
   * Returns plain text suitable for the report-import LLM parser.
   * Throws BadRequestException for bad credentials, 503 for upstream trouble.
   */
  async pullReportText(username: string, password: string): Promise<{ text: string; pages: string[] }> {
    const { http } = this.client();

    // 1. login page — collect viewstate + cookies
    const loginPage = await this.follow(http, await http.get(LOGIN_URL));
    if (loginPage.status !== 200) {
      throw new ServiceUnavailableException('IdentityIQ member portal is unreachable right now — try again shortly.');
    }
    const hidden = extractHidden(String(loginPage.data));

    // 2. submit credentials (ASP.NET form field names from the live portal)
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(hidden)) form.set(k, v);
    form.set('username', username);
    form.set('password', password);
    // common WebForms submit-button naming — harmless if absent server-side
    if (!form.has('btnLogin') && !form.has('btnSubmit')) form.set('btnLogin', 'Login');

    const loginRes = await this.follow(
      http,
      await http.post(LOGIN_URL, form.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: LOGIN_URL },
      }),
    );
    const homeHtml = String(loginRes.data || '');
    const homeText = htmlToText(homeHtml).slice(0, 600);

    if (/invalid|incorrect|failed|try again/i.test(homeText) && !/logout|sign out|welcome/i.test(homeHtml)) {
      throw new BadRequestException(
        'IdentityIQ rejected those credentials — check the username and password you created at enrollment.',
      );
    }
    const landed = /logout|sign ?out|welcome|dashboard|credit|score/i.test(homeHtml) || !/login\.aspx/i.test(String(loginRes.request?.res?.responseUrl || ''));
    if (!landed || /login\.aspx|^\s*https?:\/\/member\.identityiq\.com\/?\s*$/i.test(String(loginRes.request?.res?.responseUrl || ''))) {
      if (!/logout|sign ?out|welcome|dashboard/i.test(homeHtml)) {
        throw new ServiceUnavailableException(
          'IdentityIQ sign-in did not complete — their portal uses interactive sign-in we are still adapting to. Use the PDF import below while we finish the direct connection.',
        );
      }
    }
    if (!landed) {
      this.logger.warn('IDIQ pull: login landing ambiguous');
    }

    // 3. discover report pages from the member home
    const pages: string[] = [];
    const candidates: string[] = [];
    const seen = new Set<string>();
    const harvest = (html: string) => {
      for (const { href } of extractLinks(html)) {
        if (!href || NAV_SKIP.test(href) || href.startsWith('javascript')) continue;
        if (!REPORT_LINK.test(href)) continue;
        const abs = href.startsWith('http') ? href : `${BASE}${href.startsWith('/') ? '' : '/'}${href}`;
        if (!seen.has(abs)) {
          seen.add(abs);
          candidates.push(abs);
        }
      }
    };
    harvest(homeHtml);

    // 4. fetch candidate report pages, keep the meatiest text
    let bestText = '';
    for (const url of candidates.slice(0, 6)) {
      try {
        const res = await this.follow(http, await http.get(url));
        if (res.status !== 200) continue;
        const html = String(res.data || '');
        const text = htmlToText(html);
        pages.push(url);
        // report pages are dense with tradeline vocabulary
        const density = (text.match(/balance|payment|account|creditor|opened|bureau|equifax|experian|transunion/gi) || []).length;
        if (density > ((bestText.match(/balance|payment|account|creditor|opened|bureau|equifax|experian|transunion/gi) || []).length)) {
          bestText = text;
        }
        harvest(html); // one level deeper — some portals link bureau sub-pages
      } catch {
        // single page failure is not fatal
      }
    }

    // 5. try the discovered second-level candidates if the first pass was thin
    if (bestText.length < 3000) {
      for (const url of candidates.slice(0, 10)) {
        if (pages.includes(url)) continue;
        try {
          const res = await this.follow(http, await http.get(url));
          if (res.status !== 200) continue;
          const text = htmlToText(String(res.data || ''));
          pages.push(url);
          if (text.length > bestText.length) bestText = text;
        } catch {
          // non-fatal
        }
      }
    }

    // include the member-home text as context — often carries score summaries
    const combined = `${htmlToText(homeHtml)}\n\n${bestText}`.trim();
    if (combined.length < 1500) {
      throw new ServiceUnavailableException(
        'Signed in but could not locate the credit report pages — the portal layout may have changed. Use the PDF import as a fallback while we adapt.',
      );
    }
    return { text: combined.slice(0, 50_000), pages };
  }
}

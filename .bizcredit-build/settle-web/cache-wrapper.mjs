import worker from "./.open-next/worker.js";

const EDGE_TTL = 3600;
const NEGATIVE_EDGE_TTL = 300;
const SKIP_CACHE_PATH = /^\/api(\/|$)/;
const PUBLIC_NEGATIVE_CACHE_PATH = /^\/(?:_next|attorneys|credit-pulls|debt-relief|learn|images|assets)(\/|$)/;
const PUBLIC_DYNAMIC_CACHE_PATH = /^\/(?:attorneys|credit-pulls|debt-relief|learn|questions)(\/|$)/;
const TRACKING_PARAM = /^(utm_|fbclid|gclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|ttclid|twclid|dclid|_ga|gad_source|srsltid|vero_id|wickedid|spm|mibextid|ck_subscriber_id)/i;
const CACHE_BUSTER_PARAM = /^_rsc$/i;
const CORE_SEARCH_UA = /(?:googlebot|google-inspectiontool|bingbot|bingpreview|duckduckbot|duckduckgo)/i;
const BLOCKED_CRAWLER_UA = /(?:oai-searchbot|gptbot|ccbot|claudebot|bytespider|meta-externalagent|meta-externalads|meta-webindexer|amazonbot|perplexitybot|youbot|diffbot|keenablebot|ai2bot|cohere-ai|omgilibot|imagesiftbot|sogou|baiduspider|yandexbot|petalbot|ahrefsbot|semrushbot|mj12bot|dotbot|dataforseobot|exabot)/i;

const isBlockedCrawler = (userAgent) => {
  if (!userAgent || CORE_SEARCH_UA.test(userAgent)) return false;
  return BLOCKED_CRAWLER_UA.test(userAgent);
};

const ttlForResponse = (response) => (response.ok ? EDGE_TTL : NEGATIVE_EDGE_TTL);
const ttlHeaderFor = (ttl) => ttl * 2;

const isRscRequest = (request) =>
  request.headers.has("rsc") ||
  request.headers.has("next-router-prefetch") ||
  request.headers.has("next-router-state-tree") ||
  request.headers.has("next-router-segment-prefetch");

const normalizedUrlFor = (url) => {
  const key = new URL(url.toString());
  for (const name of [...key.searchParams.keys()]) {
    if (TRACKING_PARAM.test(name) || CACHE_BUSTER_PARAM.test(name)) {
      key.searchParams.delete(name);
    }
  }
  key.searchParams.sort();
  return key;
};

const edgeVersionFor = (env) =>
  env?.CF_VERSION_METADATA?.id || env?.CF_VERSION_METADATA?.tag || "unversioned";

const cacheKeyFor = (url, edgeVersion) => {
  const key = normalizedUrlFor(url);
  key.searchParams.set("__settle_edge_v", edgeVersion);
  return new Request(key.toString(), { method: "GET" });
};

const sha256Hex = async (value) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const rscCacheKeyFor = async (request, url, edgeVersion) => {
  const normalized = normalizedUrlFor(url);
  const digest = await sha256Hex(JSON.stringify([
    edgeVersion,
    normalized.pathname,
    normalized.search,
    request.headers.get("rsc") || "",
    request.headers.get("next-router-state-tree") || "",
    request.headers.get("next-router-prefetch") || "",
    request.headers.get("next-router-segment-prefetch") || "",
  ]));
  return new Request(`${url.origin}/__settle_rsc_cache/${digest}`, { method: "GET" });
};

const isCacheableResponse = (response, pathname) => {
  if (response.redirected || response.headers.has("set-cookie")) return false;
  if (!response.ok) {
    return (response.status === 404 || response.status === 410) && PUBLIC_NEGATIVE_CACHE_PATH.test(pathname);
  }
  const cc = response.headers.get("cache-control") || "";
  if (!/(private|no-store|no-cache)/i.test(cc)) return true;
  return PUBLIC_DYNAMIC_CACHE_PATH.test(pathname);
};

const storeEntry = async (cacheKey, response, ttl) => {
  try {
    const cached = new Response(response.body, response);
    cached.headers.set("Cache-Control", `public, max-age=${ttlHeaderFor(ttl)}, s-maxage=${ttlHeaderFor(ttl)}`);
    cached.headers.set("x-settle-cache-ts", String(Date.now()));
    cached.headers.set("x-settle-cache-ttl", String(ttl));
    await caches.default.put(cacheKey, cached);
  } catch (err) {
    console.error("cache put failed", err);
  }
};

const refreshEntry = async (cacheKey, request, env, ctx) => {
  try {
    const response = await worker.fetch(request, env, ctx);
    const pathname = new URL(request.url).pathname;
    if (isCacheableResponse(response, pathname)) {
      await storeEntry(cacheKey, response, ttlForResponse(response));
    }
  } catch (err) {
    console.error("stale refresh failed", err);
  }
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if ((request.method === "GET" || request.method === "HEAD") && request.headers.has("proxy-authorization")) {
      return new Response("Forbidden — proxy-authenticated requests are not accepted\n", {
        status: 403,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (url.hostname === "www.settleinpeace.com") {
      url.hostname = "settleinpeace.com";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }

    if ((request.method === "GET" || request.method === "HEAD") && isBlockedCrawler(request.headers.get("user-agent"))) {
      return new Response("Forbidden\n", {
        status: 403,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (request.method === "GET" || request.method === "HEAD") {
      if (pathname === "/signup" || pathname === "/signup/") {
        url.pathname = "/register";
        return Response.redirect(url.toString(), 301);
      }
      if (pathname === "/dashboard/debts" || pathname === "/dashboard/debts/") {
        url.pathname = "/debts";
        return Response.redirect(url.toString(), 301);
      }
    }

    if (request.method !== "GET" || SKIP_CACHE_PATH.test(pathname) || request.headers.has("authorization")) {
      return worker.fetch(request, env, ctx);
    }

    const edgeVersion = edgeVersionFor(env);
    const cacheKey = isRscRequest(request)
      ? await rscCacheKeyFor(request, url, edgeVersion)
      : cacheKeyFor(url, edgeVersion);
    const stored = await caches.default.match(cacheKey);
    if (stored) {
      const storedAt = Number(stored.headers.get("x-settle-cache-ts") || 0);
      const storedTtl = Number(stored.headers.get("x-settle-cache-ttl") || 0) || EDGE_TTL;
      if (storedAt > 0 && Date.now() - storedAt < storedTtl * 1000) {
        const tagged = new Response(stored.body, stored);
        tagged.headers.set("x-settle-cache", "HIT");
        return tagged;
      }
      ctx.waitUntil(refreshEntry(cacheKey, request.clone(), env, ctx));
      const tagged = new Response(stored.body, stored);
      tagged.headers.set("x-settle-cache", "STALE");
      return tagged;
    }

    const response = await worker.fetch(request, env, ctx);
    const tagged = new Response(response.body, response);
    tagged.headers.set("x-settle-cache", "MISS");
    if (isCacheableResponse(response, pathname)) {
      ctx.waitUntil(storeEntry(cacheKey, tagged.clone(), ttlForResponse(response)));
    }
    return tagged;
  },
};

export * from "./.open-next/worker.js";

#!/usr/bin/env node
/**
 * Fetches live CFPB Consumer Complaint Database stats (debt-collection product,
 * trailing 12 months) for every state in src/content/states.ts plus national
 * totals, and writes src/content/cfpb-stats.json.
 *
 * The CFPB API is free and requires no key. Be polite: sequential requests
 * with a delay between them.
 *
 * Usage: node scripts/fetch-cfpb-stats.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const statesPath = join(__dirname, '../src/content/states.ts');
const outPath = join(__dirname, '../src/content/cfpb-stats.json');

// Extract state abbreviations from the TS source (abbr: 'XX' or "XX").
const src = readFileSync(statesPath, 'utf8');
const abbrs = [...src.matchAll(/abbr:\s*["']([A-Z]{2})["']/g)].map((m) => m[1]);
if (abbrs.length < 50) {
  console.error(`Only extracted ${abbrs.length} state abbreviations — expected 51+. Aborting.`);
  process.exit(1);
}

const API = 'https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/';
const PRODUCT = 'Debt collection';
const DELAY_MS = 300;

const today = new Date();
const min = new Date(today);
min.setFullYear(min.getFullYear() - 1);
const dateMin = min.toISOString().slice(0, 10);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchStats(params) {
  const url = `${API}?size=0&product=${encodeURIComponent(PRODUCT)}&date_received_min=${dateMin}${params}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'settleinpeace-stats-fetcher/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const json = await res.json();
  const companyBuckets = json.aggregations?.company?.company?.buckets ?? [];
  const issueBuckets = json.aggregations?.issue?.issue?.buckets ?? [];
  return {
    totalComplaints: json.hits?.total?.value ?? 0,
    topCompanies: companyBuckets.slice(0, 5).map((b) => ({ name: b.key, count: b.doc_count })),
    topIssues: issueBuckets.slice(0, 5).map((b) => ({ name: b.key, count: b.doc_count })),
  };
}

const result = {
  generatedAt: today.toISOString().slice(0, 10),
  windowStart: dateMin,
  windowEnd: today.toISOString().slice(0, 10),
  product: PRODUCT,
  national: null,
  states: {},
};

console.log(`Fetching CFPB stats: product="${PRODUCT}", window ${dateMin} → today, ${abbrs.length} states + national`);

try {
  result.national = await fetchStats('');
  console.log(`  national: ${result.national.totalComplaints} complaints`);
} catch (err) {
  console.error(`  national fetch FAILED: ${err.message}`);
}

for (const abbr of abbrs) {
  await sleep(DELAY_MS);
  try {
    const stats = await fetchStats(`&state=${abbr}`);
    result.states[abbr] = stats;
    console.log(`  ${abbr}: ${stats.totalComplaints}`);
  } catch (err) {
    // Graceful degradation: omit the state entirely so pages skip the section.
    console.error(`  ${abbr} FAILED: ${err.message} — omitted from output`);
  }
}

writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n');
console.log(`Wrote ${outPath} — ${Object.keys(result.states).length}/${abbrs.length} states`);

import { All, Controller, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { LenderPullsService } from '../lender-pulls/lender-pulls.service';
import { lenderByKey, normalizeLender } from '../lender-pulls/lender-normalizer';

const DISCLAIMER =
  'Community-sourced estimate based on observed credit-report inquiries. Lender behavior varies by product, state, and over time — no outcome is guaranteed. Source: Settle In Peace Credit Pulls Database (https://settleinpeace.com/credit-pulls).';

/**
 * Public MCP server — the Credit Pulls Database as an AI-callable tool.
 * Read-only, unauthenticated (the data is already public on the SEO pages),
 * rate-limited like the web endpoints. Stateless transport: every request is
 * independent, so pm2 restarts lose nothing and there is no session store.
 */
@Controller()
@UseGuards(ThrottlerGuard)
export class McpController {
  constructor(private readonly pulls: LenderPullsService) {}

  @All('mcp')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async handle(@Req() req: Request, @Res() res: Response) {
    const server = this.buildServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  private canonicalKey(lender: string): { key: string; displayName: string; type: string | null } {
    const canonical = lenderByKey(lender.trim().toLowerCase()) || normalizeLender(lender);
    const key = canonical?.key || lender.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return { key, displayName: canonical?.displayName || lender.trim(), type: canonical?.type || null };
  }

  private async lookupOne(lender: string, state?: string) {
    const { key, displayName, type } = this.canonicalKey(lender);
    const agg = await this.pulls.aggregate(key, state);
    if (!agg.pulls.length) return { lender: displayName, found: false as const };
    return {
      lender: displayName,
      lenderType: type,
      state: agg.state,
      found: true as const,
      primaryBureau: agg.primary,
      pulls: agg.pulls.map((p) => ({ bureau: p.bureau, sharePercent: p.share })),
      confidence: agg.confidence,
      verifiedObservations: agg.verifiedSamples,
      lastObserved: agg.lastObserved,
      detailPage: `https://settleinpeace.com/credit-pulls/${key}${agg.state ? `/${agg.state.toLowerCase()}` : ''}`,
    };
  }

  private buildServer(): McpServer {
    const server = new McpServer({ name: 'settleinpeace-credit-pulls', version: '1.0.0' });

    server.registerTool(
      'lookup_lender_pulls',
      {
        title: 'Look up which credit bureau a lender pulls',
        description:
          'Which credit bureau (Equifax, Experian, TransUnion) a lender, bank, credit-card issuer, or auto-finance company pulls when checking credit — with per-state breakdowns. Based on verified observations from real imported credit reports plus community data. Use when someone asks where to apply, which bureau a lender uses, or how to avoid wasting a hard inquiry.',
        inputSchema: {
          lender: z.string().describe('Lender name, e.g. "PenFed", "Chase", "Ally Financial"'),
          state: z.string().length(2).optional().describe('Two-letter US state code, e.g. "CA" — pull behavior often varies by state'),
        },
      },
      async ({ lender, state }) => {
        const result = await this.lookupOne(lender, state);
        return {
          content: [{ type: 'text', text: JSON.stringify({ ...result, disclaimer: DISCLAIMER }, null, 2) }],
        };
      },
    );

    server.registerTool(
      'compare_lender_pulls',
      {
        title: 'Compare bureau pull behavior across lenders',
        description:
          'Compare which credit bureaus 2–4 lenders pull, optionally for one state. Use when someone is choosing between lenders and wants to apply where their strongest bureau file will be checked.',
        inputSchema: {
          lenders: z.array(z.string()).min(2).max(4).describe('Two to four lender names to compare'),
          state: z.string().length(2).optional().describe('Two-letter US state code'),
        },
      },
      async ({ lenders, state }) => {
        const results = await Promise.all(lenders.map((l) => this.lookupOne(l, state)));
        return {
          content: [{ type: 'text', text: JSON.stringify({ comparison: results, disclaimer: DISCLAIMER }, null, 2) }],
        };
      },
    );

    server.registerTool(
      'list_lenders',
      {
        title: 'List lenders in the Credit Pulls Database',
        description:
          'List the lenders tracked in the Settle In Peace Credit Pulls Database — banks, credit unions, card issuers, and auto-finance companies with observed bureau-pull data.',
        inputSchema: {},
      },
      async () => {
        const rows = await this.pulls.directory();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  lenders: rows.slice(0, 200).map((r) => ({ name: r.displayName, type: r.type, observations: r.observations })),
                  totalTracked: rows.length,
                  browseUrl: 'https://settleinpeace.com/credit-pulls',
                  disclaimer: DISCLAIMER,
                },
                null,
                2,
              ),
            },
          ],
        };
      },
    );

    return server;
  }
}

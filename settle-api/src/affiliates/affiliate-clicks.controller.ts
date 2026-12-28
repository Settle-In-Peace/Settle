import { Body, Controller, Post } from '@nestjs/common';
import { AffiliatesService } from './affiliates.service';

/**
 * Outbound-click ingest — called by settle-web's /out/<offer> redirect
 * post-response (next/server `after`). Open but strictly validated in the
 * service: worst-case abuse is junk rows in an admin-only table, and no
 * PII is stored beyond referer/UA. Write-only — no read routes here.
 */
@Controller('affiliates/clicks')
export class AffiliateClicksController {
  constructor(private readonly affiliatesService: AffiliatesService) {}

  @Post()
  record(
    @Body()
    body: {
      offer?: string;
      clickId?: string;
      referer?: string;
      userAgent?: string;
    },
  ) {
    return this.affiliatesService.recordClick(body ?? {});
  }
}

import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface LobAddress {
  name?: string;
  company?: string;
  address_line1: string;
  address_line2?: string;
  address_city: string;
  address_state: string;
  address_zip: string;
  address_country?: string;
}

export interface LobLetterCreateInput {
  description: string;
  to: LobAddress;
  from: LobAddress;
  file: string;
  idempotencyKey: string;
}

export interface LobLetterResponse {
  id: string;
  tracking_number?: string;
  carrier?: string;
  expected_delivery_date?: string;
  send_date?: string;
  url?: string;
  object?: string;
  [key: string]: unknown;
}

@Injectable()
export class LobService {
  private readonly logger = new Logger(LobService.name);

  constructor(private readonly configService: ConfigService) {}

  get apiKey(): string | undefined {
    return this.configService.get<string>('LOB_API_KEY')?.trim();
  }

  /** test/live selector. Inferred from the key prefix when LOB_ENV is absent. */
  get environment(): 'test' | 'live' | 'unknown' {
    const explicit = (this.configService.get<string>('LOB_ENV') || '').trim().toLowerCase();
    if (explicit === 'test' || explicit === 'live') return explicit;
    const key = this.apiKey || '';
    if (key.startsWith('test_')) return 'test';
    if (key.startsWith('live_')) return 'live';
    return 'unknown';
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey) && this.environment !== 'unknown' && this.keyMatchesEnvironment();
  }

  configurationError(): string | null {
    if (!this.apiKey) {
      return 'Sprint Mail is unavailable because LOB_API_KEY is not configured.';
    }
    if (this.environment === 'unknown') {
      return 'Sprint Mail is unavailable because LOB_ENV must be test or live (or the key must use a test_/live_ prefix).';
    }
    if (!this.keyMatchesEnvironment()) {
      return `Sprint Mail is unavailable because LOB_ENV=${this.environment} does not match the configured Lob key prefix.`;
    }
    return null;
  }

  assertConfigured(): void {
    const error = this.configurationError();
    if (error) throw new ServiceUnavailableException(error);
  }

  private keyMatchesEnvironment(): boolean {
    const key = this.apiKey || '';
    if (this.environment === 'test') return key.startsWith('test_');
    if (this.environment === 'live') return key.startsWith('live_');
    return false;
  }

  async createLetter(input: LobLetterCreateInput): Promise<LobLetterResponse> {
    this.assertConfigured();
    const auth = Buffer.from(`${this.apiKey}:`).toString('base64');
    const response = await fetch('https://api.lob.com/v1/letters', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify({
        description: input.description,
        to: input.to,
        from: input.from,
        file: input.file,
        color: false,
        double_sided: true,
        mail_type: 'usps_first_class',
        extra_service: 'certified',
        use_type: 'operational',
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = (data as { error?: { message?: string }; message?: string }).error?.message
        || (data as { message?: string }).message
        || `Lob letter creation failed with HTTP ${response.status}`;
      this.logger.warn(`Lob letter creation failed: ${message}`);
      throw new BadGatewayException(message);
    }
    return data as LobLetterResponse;
  }
}

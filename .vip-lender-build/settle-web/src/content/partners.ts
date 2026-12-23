// Registry of debt-relief partner programs Settle In Peace is affiliated with.
// Empty = the "provider network launching soon" state renders instead.
// When the first affiliate partnership is signed, add an entry here — no code changes needed.

export interface PartnerProgram {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  feeModel: string; // e.g. "No upfront fees — performance fee on settled debt (varies by state)"
  minDebt: string; // e.g. "$7,500"
  programLength: string; // e.g. "24–48 months"
  accreditations: string[]; // e.g. ["AFCC member", "IAPDA certified"]
  statesServedNote?: string;
  signupHref: string; // outbound affiliate link or /r/:code landing
}

export const PARTNER_PROGRAMS: PartnerProgram[] = [];

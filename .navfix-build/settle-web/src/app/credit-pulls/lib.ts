/**
 * Data access for the public credit-pulls lookup. Server-side fetches —
 * pages render real data into HTML for search engines.
 */
import { throwUnlessLocalApi } from '../../lib/serverApi';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';

export interface PullShare {
  bureau: string;
  share: number;
  weight: number;
}

export interface LookupResult {
  creditorKey: string;
  lenderName: string;
  lenderType: string | null;
  state: string | null;
  pulls: PullShare[];
  primary: string | null;
  confidence: 'low' | 'medium' | 'high';
  samples: number;
  stateSamples: number;
  verifiedSamples: number;
  seedOnly: boolean;
  lastObserved: string | null;
  disclaimer: string;
}

export interface DirectoryEntry {
  key: string;
  displayName: string;
  type: string;
  observations: number;
}

export async function lookupPull(lender: string, state?: string): Promise<LookupResult | null> {
  const qs = new URLSearchParams({ lender });
  if (state) qs.set('state', state);
  try {
    const res = await fetch(`${API}/lender-pulls/lookup?${qs}`, { next: { revalidate: 3600 } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Credit pull lookup failed with ${res.status}`);
    return (await res.json()) as LookupResult;
  } catch (error) {
    throwUnlessLocalApi(error);
    return null;
  }
}

export async function directory(): Promise<DirectoryEntry[]> {
  try {
    const res = await fetch(`${API}/lender-pulls/directory`, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error(`Credit pull directory failed with ${res.status}`);
    return (await res.json()) as DirectoryEntry[];
  } catch (error) {
    throwUnlessLocalApi(error);
    return [];
  }
}

export const BUREAU_LABEL: Record<string, string> = {
  equifax: 'Equifax',
  experian: 'Experian',
  transunion: 'TransUnion',
};

export const US_STATES: { abbr: string; name: string }[] = [
  { abbr: 'AL', name: 'Alabama' }, { abbr: 'AK', name: 'Alaska' }, { abbr: 'AZ', name: 'Arizona' }, { abbr: 'AR', name: 'Arkansas' },
  { abbr: 'CA', name: 'California' }, { abbr: 'CO', name: 'Colorado' }, { abbr: 'CT', name: 'Connecticut' }, { abbr: 'DE', name: 'Delaware' },
  { abbr: 'FL', name: 'Florida' }, { abbr: 'GA', name: 'Georgia' }, { abbr: 'HI', name: 'Hawaii' }, { abbr: 'ID', name: 'Idaho' },
  { abbr: 'IL', name: 'Illinois' }, { abbr: 'IN', name: 'Indiana' }, { abbr: 'IA', name: 'Iowa' }, { abbr: 'KS', name: 'Kansas' },
  { abbr: 'KY', name: 'Kentucky' }, { abbr: 'LA', name: 'Louisiana' }, { abbr: 'ME', name: 'Maine' }, { abbr: 'MD', name: 'Maryland' },
  { abbr: 'MA', name: 'Massachusetts' }, { abbr: 'MI', name: 'Michigan' }, { abbr: 'MN', name: 'Minnesota' }, { abbr: 'MS', name: 'Mississippi' },
  { abbr: 'MO', name: 'Missouri' }, { abbr: 'MT', name: 'Montana' }, { abbr: 'NE', name: 'Nebraska' }, { abbr: 'NV', name: 'Nevada' },
  { abbr: 'NH', name: 'New Hampshire' }, { abbr: 'NJ', name: 'New Jersey' }, { abbr: 'NM', name: 'New Mexico' }, { abbr: 'NY', name: 'New York' },
  { abbr: 'NC', name: 'North Carolina' }, { abbr: 'ND', name: 'North Dakota' }, { abbr: 'OH', name: 'Ohio' }, { abbr: 'OK', name: 'Oklahoma' },
  { abbr: 'OR', name: 'Oregon' }, { abbr: 'PA', name: 'Pennsylvania' }, { abbr: 'RI', name: 'Rhode Island' }, { abbr: 'SC', name: 'South Carolina' },
  { abbr: 'SD', name: 'South Dakota' }, { abbr: 'TN', name: 'Tennessee' }, { abbr: 'TX', name: 'Texas' }, { abbr: 'UT', name: 'Utah' },
  { abbr: 'VT', name: 'Vermont' }, { abbr: 'VA', name: 'Virginia' }, { abbr: 'WA', name: 'Washington' }, { abbr: 'WV', name: 'West Virginia' },
  { abbr: 'WI', name: 'Wisconsin' }, { abbr: 'WY', name: 'Wyoming' },
];

export function stateName(abbr: string): string {
  return US_STATES.find((s) => s.abbr === abbr.toUpperCase())?.name || abbr.toUpperCase();
}

export function confidenceLabel(r: LookupResult): string {
  if (r.confidence === 'high') return 'High confidence — many verified reports';
  if (r.confidence === 'medium') return 'Growing confidence — verified reports coming in';
  return r.seedOnly ? 'Early estimate — based on published community research' : 'Low confidence — few observations so far';
}

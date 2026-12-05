/**
 * Top US cities for the /debt-relief/[state]/[city] programmatic layer.
 * Each city anchors to its state's data (statute of limitations, community
 * property) — no city-level financial stats are fabricated.
 *
 * Primary-county reference is derived from the Census-based Simplemaps US Cities
 * Database (CC BY 4.0, https://simplemaps.com/data/us-cities). Population figures
 * from that dataset are not displayed because they are not current enough for SEO copy.
 */

export interface CityInfo {
  slug: string;
  name: string;
  /** References STATES[].slug in content/states.ts */
  stateSlug: string;
  /** Primary county for court-jurisdiction orientation. Some city boundaries cross county lines; verify on the summons. */
  primaryCounty: string;
}

export const CITIES: CityInfo[] = [
  // Alabama
  { slug: 'birmingham', name: 'Birmingham', stateSlug: 'alabama', primaryCounty: "Jefferson" },
  { slug: 'montgomery', name: 'Montgomery', stateSlug: 'alabama', primaryCounty: "Montgomery" },
  { slug: 'huntsville', name: 'Huntsville', stateSlug: 'alabama', primaryCounty: "Madison" },
  // Alaska
  { slug: 'anchorage', name: 'Anchorage', stateSlug: 'alaska', primaryCounty: "Anchorage" },
  // Arizona
  { slug: 'phoenix', name: 'Phoenix', stateSlug: 'arizona', primaryCounty: "Maricopa" },
  { slug: 'tucson', name: 'Tucson', stateSlug: 'arizona', primaryCounty: "Pima" },
  { slug: 'mesa', name: 'Mesa', stateSlug: 'arizona', primaryCounty: "Maricopa" },
  { slug: 'chandler', name: 'Chandler', stateSlug: 'arizona', primaryCounty: "Maricopa" },
  { slug: 'scottsdale', name: 'Scottsdale', stateSlug: 'arizona', primaryCounty: "Maricopa" },
  { slug: 'gilbert', name: 'Gilbert', stateSlug: 'arizona', primaryCounty: "Maricopa" },
  { slug: 'glendale-az', name: 'Glendale', stateSlug: 'arizona', primaryCounty: "Maricopa" },
  // Arkansas
  { slug: 'little-rock', name: 'Little Rock', stateSlug: 'arkansas', primaryCounty: "Pulaski" },
  { slug: 'fayetteville', name: 'Fayetteville', stateSlug: 'arkansas', primaryCounty: "Washington" },
  // California
  { slug: 'los-angeles', name: 'Los Angeles', stateSlug: 'california', primaryCounty: "Los Angeles" },
  { slug: 'san-diego', name: 'San Diego', stateSlug: 'california', primaryCounty: "San Diego" },
  { slug: 'san-jose', name: 'San Jose', stateSlug: 'california', primaryCounty: "Santa Clara" },
  { slug: 'san-francisco', name: 'San Francisco', stateSlug: 'california', primaryCounty: "San Francisco" },
  { slug: 'fresno', name: 'Fresno', stateSlug: 'california', primaryCounty: "Fresno" },
  { slug: 'sacramento', name: 'Sacramento', stateSlug: 'california', primaryCounty: "Sacramento" },
  { slug: 'long-beach', name: 'Long Beach', stateSlug: 'california', primaryCounty: "Los Angeles" },
  { slug: 'oakland', name: 'Oakland', stateSlug: 'california', primaryCounty: "Alameda" },
  { slug: 'bakersfield', name: 'Bakersfield', stateSlug: 'california', primaryCounty: "Kern" },
  { slug: 'anaheim', name: 'Anaheim', stateSlug: 'california', primaryCounty: "Orange" },
  { slug: 'riverside', name: 'Riverside', stateSlug: 'california', primaryCounty: "Riverside" },
  { slug: 'stockton', name: 'Stockton', stateSlug: 'california', primaryCounty: "San Joaquin" },
  { slug: 'irvine', name: 'Irvine', stateSlug: 'california', primaryCounty: "Orange" },
  { slug: 'chula-vista', name: 'Chula Vista', stateSlug: 'california', primaryCounty: "San Diego" },
  { slug: 'fremont', name: 'Fremont', stateSlug: 'california', primaryCounty: "Alameda" },
  { slug: 'santa-ana', name: 'Santa Ana', stateSlug: 'california', primaryCounty: "Orange" },
  // Colorado
  { slug: 'denver', name: 'Denver', stateSlug: 'colorado', primaryCounty: "Denver" },
  { slug: 'colorado-springs', name: 'Colorado Springs', stateSlug: 'colorado', primaryCounty: "El Paso" },
  { slug: 'aurora-co', name: 'Aurora', stateSlug: 'colorado', primaryCounty: "Arapahoe" },
  { slug: 'fort-collins', name: 'Fort Collins', stateSlug: 'colorado', primaryCounty: "Larimer" },
  // Connecticut
  { slug: 'bridgeport', name: 'Bridgeport', stateSlug: 'connecticut', primaryCounty: "Fairfield" },
  { slug: 'hartford', name: 'Hartford', stateSlug: 'connecticut', primaryCounty: "Hartford" },
  { slug: 'new-haven', name: 'New Haven', stateSlug: 'connecticut', primaryCounty: "New Haven" },
  // Delaware
  { slug: 'wilmington', name: 'Wilmington', stateSlug: 'delaware', primaryCounty: "New Castle" },
  // DC
  { slug: 'washington', name: 'Washington', stateSlug: 'district-of-columbia', primaryCounty: "District of Columbia" },
  // Florida
  { slug: 'jacksonville', name: 'Jacksonville', stateSlug: 'florida', primaryCounty: "Duval" },
  { slug: 'miami', name: 'Miami', stateSlug: 'florida', primaryCounty: "Miami-Dade" },
  { slug: 'tampa', name: 'Tampa', stateSlug: 'florida', primaryCounty: "Hillsborough" },
  { slug: 'orlando', name: 'Orlando', stateSlug: 'florida', primaryCounty: "Orange" },
  { slug: 'st-petersburg', name: 'St. Petersburg', stateSlug: 'florida', primaryCounty: "Pinellas" },
  { slug: 'hialeah', name: 'Hialeah', stateSlug: 'florida', primaryCounty: "Miami-Dade" },
  { slug: 'tallahassee', name: 'Tallahassee', stateSlug: 'florida', primaryCounty: "Leon" },
  { slug: 'fort-lauderdale', name: 'Fort Lauderdale', stateSlug: 'florida', primaryCounty: "Broward" },
  { slug: 'port-st-lucie', name: 'Port St. Lucie', stateSlug: 'florida', primaryCounty: "Saint Lucie" },
  { slug: 'cape-coral', name: 'Cape Coral', stateSlug: 'florida', primaryCounty: "Lee" },
  // Georgia
  { slug: 'atlanta', name: 'Atlanta', stateSlug: 'georgia', primaryCounty: "Fulton" },
  { slug: 'augusta', name: 'Augusta', stateSlug: 'georgia', primaryCounty: "Richmond" },
  { slug: 'columbus-ga', name: 'Columbus', stateSlug: 'georgia', primaryCounty: "Muscogee" },
  { slug: 'savannah', name: 'Savannah', stateSlug: 'georgia', primaryCounty: "Chatham" },
  // Hawaii
  { slug: 'honolulu', name: 'Honolulu', stateSlug: 'hawaii', primaryCounty: "Honolulu" },
  // Idaho
  { slug: 'boise', name: 'Boise', stateSlug: 'idaho', primaryCounty: "Ada" },
  // Illinois
  { slug: 'chicago', name: 'Chicago', stateSlug: 'illinois', primaryCounty: "Cook" },
  { slug: 'aurora-il', name: 'Aurora', stateSlug: 'illinois', primaryCounty: "Kane" },
  { slug: 'naperville', name: 'Naperville', stateSlug: 'illinois', primaryCounty: "DuPage" },
  { slug: 'joliet', name: 'Joliet', stateSlug: 'illinois', primaryCounty: "Will" },
  { slug: 'rockford', name: 'Rockford', stateSlug: 'illinois', primaryCounty: "Winnebago" },
  { slug: 'springfield-il', name: 'Springfield', stateSlug: 'illinois', primaryCounty: "Sangamon" },
  // Indiana
  { slug: 'indianapolis', name: 'Indianapolis', stateSlug: 'indiana', primaryCounty: "Marion" },
  { slug: 'fort-wayne', name: 'Fort Wayne', stateSlug: 'indiana', primaryCounty: "Allen" },
  { slug: 'evansville', name: 'Evansville', stateSlug: 'indiana', primaryCounty: "Vanderburgh" },
  // Iowa
  { slug: 'des-moines', name: 'Des Moines', stateSlug: 'iowa', primaryCounty: "Polk" },
  { slug: 'cedar-rapids', name: 'Cedar Rapids', stateSlug: 'iowa', primaryCounty: "Linn" },
  // Kansas
  { slug: 'wichita', name: 'Wichita', stateSlug: 'kansas', primaryCounty: "Sedgwick" },
  { slug: 'overland-park', name: 'Overland Park', stateSlug: 'kansas', primaryCounty: "Johnson" },
  { slug: 'kansas-city-ks', name: 'Kansas City', stateSlug: 'kansas', primaryCounty: "Wyandotte" },
  // Kentucky
  { slug: 'louisville', name: 'Louisville', stateSlug: 'kentucky', primaryCounty: "Jefferson" },
  { slug: 'lexington', name: 'Lexington', stateSlug: 'kentucky', primaryCounty: "Fayette" },
  // Louisiana
  { slug: 'new-orleans', name: 'New Orleans', stateSlug: 'louisiana', primaryCounty: "Orleans" },
  { slug: 'baton-rouge', name: 'Baton Rouge', stateSlug: 'louisiana', primaryCounty: "East Baton Rouge" },
  { slug: 'shreveport', name: 'Shreveport', stateSlug: 'louisiana', primaryCounty: "Caddo" },
  { slug: 'lafayette', name: 'Lafayette', stateSlug: 'louisiana', primaryCounty: "Lafayette" },
  // Maine
  { slug: 'portland-me', name: 'Portland', stateSlug: 'maine', primaryCounty: "Cumberland" },
  // Maryland
  { slug: 'baltimore', name: 'Baltimore', stateSlug: 'maryland', primaryCounty: "Baltimore (city)" },
  // Massachusetts
  { slug: 'boston', name: 'Boston', stateSlug: 'massachusetts', primaryCounty: "Suffolk" },
  { slug: 'worcester', name: 'Worcester', stateSlug: 'massachusetts', primaryCounty: "Worcester" },
  { slug: 'springfield-ma', name: 'Springfield', stateSlug: 'massachusetts', primaryCounty: "Hampden" },
  // Michigan
  { slug: 'detroit', name: 'Detroit', stateSlug: 'michigan', primaryCounty: "Wayne" },
  { slug: 'grand-rapids', name: 'Grand Rapids', stateSlug: 'michigan', primaryCounty: "Kent" },
  { slug: 'warren', name: 'Warren', stateSlug: 'michigan', primaryCounty: "Macomb" },
  { slug: 'ann-arbor', name: 'Ann Arbor', stateSlug: 'michigan', primaryCounty: "Washtenaw" },
  // Minnesota
  { slug: 'minneapolis', name: 'Minneapolis', stateSlug: 'minnesota', primaryCounty: "Hennepin" },
  { slug: 'st-paul', name: 'St. Paul', stateSlug: 'minnesota', primaryCounty: "Ramsey" },
  { slug: 'rochester-mn', name: 'Rochester', stateSlug: 'minnesota', primaryCounty: "Olmsted" },
  // Mississippi
  { slug: 'jackson', name: 'Jackson', stateSlug: 'mississippi', primaryCounty: "Hinds" },
  { slug: 'gulfport', name: 'Gulfport', stateSlug: 'mississippi', primaryCounty: "Harrison" },
  // Missouri
  { slug: 'kansas-city-mo', name: 'Kansas City', stateSlug: 'missouri', primaryCounty: "Jackson" },
  { slug: 'st-louis', name: 'St. Louis', stateSlug: 'missouri', primaryCounty: "St. Louis (city)" },
  { slug: 'springfield-mo', name: 'Springfield', stateSlug: 'missouri', primaryCounty: "Greene" },
  { slug: 'columbia-mo', name: 'Columbia', stateSlug: 'missouri', primaryCounty: "Boone" },
  // Montana
  { slug: 'billings', name: 'Billings', stateSlug: 'montana', primaryCounty: "Yellowstone" },
  { slug: 'missoula', name: 'Missoula', stateSlug: 'montana', primaryCounty: "Missoula" },
  // Nebraska
  { slug: 'omaha', name: 'Omaha', stateSlug: 'nebraska', primaryCounty: "Douglas" },
  { slug: 'lincoln', name: 'Lincoln', stateSlug: 'nebraska', primaryCounty: "Lancaster" },
  // Nevada
  { slug: 'las-vegas', name: 'Las Vegas', stateSlug: 'nevada', primaryCounty: "Clark" },
  { slug: 'henderson', name: 'Henderson', stateSlug: 'nevada', primaryCounty: "Clark" },
  { slug: 'reno', name: 'Reno', stateSlug: 'nevada', primaryCounty: "Washoe" },
  { slug: 'north-las-vegas', name: 'North Las Vegas', stateSlug: 'nevada', primaryCounty: "Clark" },
  // New Hampshire
  { slug: 'manchester', name: 'Manchester', stateSlug: 'new-hampshire', primaryCounty: "Hillsborough" },
  { slug: 'nashua', name: 'Nashua', stateSlug: 'new-hampshire', primaryCounty: "Hillsborough" },
  // New Jersey
  { slug: 'newark', name: 'Newark', stateSlug: 'new-jersey', primaryCounty: "Essex" },
  { slug: 'jersey-city', name: 'Jersey City', stateSlug: 'new-jersey', primaryCounty: "Hudson" },
  { slug: 'paterson', name: 'Paterson', stateSlug: 'new-jersey', primaryCounty: "Passaic" },
  { slug: 'elizabeth', name: 'Elizabeth', stateSlug: 'new-jersey', primaryCounty: "Union" },
  // New Mexico
  { slug: 'albuquerque', name: 'Albuquerque', stateSlug: 'new-mexico', primaryCounty: "Bernalillo" },
  { slug: 'las-cruces', name: 'Las Cruces', stateSlug: 'new-mexico', primaryCounty: "Dona Ana" },
  // New York
  { slug: 'new-york-city', name: 'New York City', stateSlug: 'new-york', primaryCounty: "New York" },
  { slug: 'buffalo', name: 'Buffalo', stateSlug: 'new-york', primaryCounty: "Erie" },
  { slug: 'rochester-ny', name: 'Rochester', stateSlug: 'new-york', primaryCounty: "Monroe" },
  { slug: 'yonkers', name: 'Yonkers', stateSlug: 'new-york', primaryCounty: "Westchester" },
  { slug: 'syracuse', name: 'Syracuse', stateSlug: 'new-york', primaryCounty: "Onondaga" },
  { slug: 'albany', name: 'Albany', stateSlug: 'new-york', primaryCounty: "Albany" },
  // North Carolina
  { slug: 'charlotte', name: 'Charlotte', stateSlug: 'north-carolina', primaryCounty: "Mecklenburg" },
  { slug: 'raleigh', name: 'Raleigh', stateSlug: 'north-carolina', primaryCounty: "Wake" },
  { slug: 'greensboro', name: 'Greensboro', stateSlug: 'north-carolina', primaryCounty: "Guilford" },
  { slug: 'durham', name: 'Durham', stateSlug: 'north-carolina', primaryCounty: "Durham" },
  { slug: 'winston-salem', name: 'Winston-Salem', stateSlug: 'north-carolina', primaryCounty: "Forsyth" },
  { slug: 'fayetteville-nc', name: 'Fayetteville', stateSlug: 'north-carolina', primaryCounty: "Cumberland" },
  // North Dakota
  { slug: 'fargo', name: 'Fargo', stateSlug: 'north-dakota', primaryCounty: "Cass" },
  // Ohio
  { slug: 'columbus-oh', name: 'Columbus', stateSlug: 'ohio', primaryCounty: "Franklin" },
  { slug: 'cleveland', name: 'Cleveland', stateSlug: 'ohio', primaryCounty: "Cuyahoga" },
  { slug: 'cincinnati', name: 'Cincinnati', stateSlug: 'ohio', primaryCounty: "Hamilton" },
  { slug: 'toledo', name: 'Toledo', stateSlug: 'ohio', primaryCounty: "Lucas" },
  { slug: 'akron', name: 'Akron', stateSlug: 'ohio', primaryCounty: "Summit" },
  { slug: 'dayton', name: 'Dayton', stateSlug: 'ohio', primaryCounty: "Montgomery" },
  // Oklahoma
  { slug: 'oklahoma-city', name: 'Oklahoma City', stateSlug: 'oklahoma', primaryCounty: "Oklahoma" },
  { slug: 'tulsa', name: 'Tulsa', stateSlug: 'oklahoma', primaryCounty: "Tulsa" },
  // Oregon
  { slug: 'portland', name: 'Portland', stateSlug: 'oregon', primaryCounty: "Multnomah" },
  { slug: 'salem', name: 'Salem', stateSlug: 'oregon', primaryCounty: "Marion" },
  { slug: 'eugene', name: 'Eugene', stateSlug: 'oregon', primaryCounty: "Lane" },
  // Pennsylvania
  { slug: 'philadelphia', name: 'Philadelphia', stateSlug: 'pennsylvania', primaryCounty: "Philadelphia" },
  { slug: 'pittsburgh', name: 'Pittsburgh', stateSlug: 'pennsylvania', primaryCounty: "Allegheny" },
  { slug: 'allentown', name: 'Allentown', stateSlug: 'pennsylvania', primaryCounty: "Lehigh" },
  { slug: 'erie', name: 'Erie', stateSlug: 'pennsylvania', primaryCounty: "Erie" },
  // Rhode Island
  { slug: 'providence', name: 'Providence', stateSlug: 'rhode-island', primaryCounty: "Providence" },
  // South Carolina
  { slug: 'charleston', name: 'Charleston', stateSlug: 'south-carolina', primaryCounty: "Charleston" },
  { slug: 'columbia-sc', name: 'Columbia', stateSlug: 'south-carolina', primaryCounty: "Richland" },
  { slug: 'greenville-sc', name: 'Greenville', stateSlug: 'south-carolina', primaryCounty: "Greenville" },
  // South Dakota
  { slug: 'sioux-falls', name: 'Sioux Falls', stateSlug: 'south-dakota', primaryCounty: "Minnehaha" },
  // Tennessee
  { slug: 'nashville', name: 'Nashville', stateSlug: 'tennessee', primaryCounty: "Davidson" },
  { slug: 'memphis', name: 'Memphis', stateSlug: 'tennessee', primaryCounty: "Shelby" },
  { slug: 'knoxville', name: 'Knoxville', stateSlug: 'tennessee', primaryCounty: "Knox" },
  { slug: 'chattanooga', name: 'Chattanooga', stateSlug: 'tennessee', primaryCounty: "Hamilton" },
  // Texas
  { slug: 'houston', name: 'Houston', stateSlug: 'texas', primaryCounty: "Harris" },
  { slug: 'san-antonio', name: 'San Antonio', stateSlug: 'texas', primaryCounty: "Bexar" },
  { slug: 'dallas', name: 'Dallas', stateSlug: 'texas', primaryCounty: "Dallas" },
  { slug: 'austin', name: 'Austin', stateSlug: 'texas', primaryCounty: "Travis" },
  { slug: 'fort-worth', name: 'Fort Worth', stateSlug: 'texas', primaryCounty: "Tarrant" },
  { slug: 'el-paso', name: 'El Paso', stateSlug: 'texas', primaryCounty: "El Paso" },
  { slug: 'arlington-tx', name: 'Arlington', stateSlug: 'texas', primaryCounty: "Tarrant" },
  { slug: 'corpus-christi', name: 'Corpus Christi', stateSlug: 'texas', primaryCounty: "Nueces" },
  { slug: 'plano', name: 'Plano', stateSlug: 'texas', primaryCounty: "Collin" },
  { slug: 'laredo', name: 'Laredo', stateSlug: 'texas', primaryCounty: "Webb" },
  { slug: 'lubbock', name: 'Lubbock', stateSlug: 'texas', primaryCounty: "Lubbock" },
  // Utah
  { slug: 'salt-lake-city', name: 'Salt Lake City', stateSlug: 'utah', primaryCounty: "Salt Lake" },
  { slug: 'west-valley-city', name: 'West Valley City', stateSlug: 'utah', primaryCounty: "Salt Lake" },
  { slug: 'provo', name: 'Provo', stateSlug: 'utah', primaryCounty: "Utah" },
  // Vermont
  { slug: 'burlington', name: 'Burlington', stateSlug: 'vermont', primaryCounty: "Chittenden" },
  // Virginia
  { slug: 'virginia-beach', name: 'Virginia Beach', stateSlug: 'virginia', primaryCounty: "Virginia Beach (city)" },
  { slug: 'norfolk', name: 'Norfolk', stateSlug: 'virginia', primaryCounty: "Norfolk (city)" },
  { slug: 'richmond', name: 'Richmond', stateSlug: 'virginia', primaryCounty: "Richmond (city)" },
  { slug: 'chesapeake', name: 'Chesapeake', stateSlug: 'virginia', primaryCounty: "Chesapeake (city)" },
  { slug: 'arlington-va', name: 'Arlington', stateSlug: 'virginia', primaryCounty: "Arlington" },
  // Washington
  { slug: 'seattle', name: 'Seattle', stateSlug: 'washington', primaryCounty: "King" },
  { slug: 'spokane', name: 'Spokane', stateSlug: 'washington', primaryCounty: "Spokane" },
  { slug: 'tacoma', name: 'Tacoma', stateSlug: 'washington', primaryCounty: "Pierce" },
  { slug: 'vancouver-wa', name: 'Vancouver', stateSlug: 'washington', primaryCounty: "Clark" },
  // West Virginia
  { slug: 'charleston-wv', name: 'Charleston', stateSlug: 'west-virginia', primaryCounty: "Kanawha" },
  // Wisconsin
  { slug: 'milwaukee', name: 'Milwaukee', stateSlug: 'wisconsin', primaryCounty: "Milwaukee" },
  { slug: 'madison', name: 'Madison', stateSlug: 'wisconsin', primaryCounty: "Dane" },
  { slug: 'green-bay', name: 'Green Bay', stateSlug: 'wisconsin', primaryCounty: "Brown" },
  // Wyoming
  { slug: 'cheyenne', name: 'Cheyenne', stateSlug: 'wyoming', primaryCounty: "Laramie" },
];

export function getAllCitySlugs() {
  return CITIES.map((c) => ({ state: c.stateSlug, city: c.slug }));
}

export function getCity(stateSlug: string, citySlug: string): CityInfo | undefined {
  return CITIES.find((c) => c.stateSlug === stateSlug && c.slug === citySlug);
}

export function getCitiesByState(stateSlug: string): CityInfo[] {
  return CITIES.filter((c) => c.stateSlug === stateSlug);
}

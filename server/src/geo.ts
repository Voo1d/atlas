/**
 * Geographic helpers. A destination's continent depends only on its country, so it is derived here
 * instead of being stored in destinations (storing it would create a transitive dependency and break 3NF).
 */
export const CONTINENTS = ["Europe", "Asia", "Africa", "North America", "South America", "Oceania"] as const;
export type Continent = (typeof CONTINENTS)[number];

const BY_COUNTRY: Record<string, Continent> = {
  "United States": "North America", Canada: "North America", Guatemala: "North America", Mexico: "North America",
  Argentina: "South America", Chile: "South America", Bolivia: "South America", Peru: "South America",
  Brazil: "South America", Ecuador: "South America", Colombia: "South America", Venezuela: "South America",
  Croatia: "Europe", Norway: "Europe", Ireland: "Europe", "United Kingdom": "Europe", Italy: "Europe",
  Switzerland: "Europe", Slovenia: "Europe", Iceland: "Europe", Greece: "Europe", Austria: "Europe",
  France: "Europe", Poland: "Europe", Romania: "Europe", Georgia: "Europe",
  Tanzania: "Africa", Zambia: "Africa", Namibia: "Africa", Botswana: "Africa", "South Africa": "Africa",
  Madagascar: "Africa", Uganda: "Africa",
  Turkey: "Asia", Jordan: "Asia", Yemen: "Asia", Nepal: "Asia", Vietnam: "Asia", China: "Asia", Japan: "Asia",
  "South Korea": "Asia", Indonesia: "Asia", Philippines: "Asia", Maldives: "Asia", Pakistan: "Asia", India: "Asia",
  Bangladesh: "Asia", "Sri Lanka": "Asia", Myanmar: "Asia", Malaysia: "Asia", Mongolia: "Asia", Tajikistan: "Asia",
  Kazakhstan: "Asia", Kyrgyzstan: "Asia", Uzbekistan: "Asia",
  Australia: "Oceania", "New Zealand": "Oceania",
};

export const continentOf = (country: string): Continent | null => BY_COUNTRY[country] ?? null;
export const countriesIn = (continent: string) => Object.keys(BY_COUNTRY).filter(c => BY_COUNTRY[c] === continent);

/** Order in which a destination's tags are used as its single display category. */
export const CATEGORY_ORDER = ["fjord", "waterfall", "glacier", "volcano", "canyon", "lake", "mountain", "reef", "island",
  "desert", "salt-flat", "rainforest", "forest", "wetland", "river", "savanna", "coast", "cliff", "geology", "wildlife",
  "national-park", "trek"];
/** A tag flagged is_primary in destination_tags wins; otherwise the first tag in CATEGORY_ORDER. */
export const primaryCategory = (tags: string[], primary?: string | null) =>
  (primary && tags.includes(primary) ? primary : null) ?? CATEGORY_ORDER.find(c => tags.includes(c)) ?? tags[0] ?? null;

/** Landing-page "nature" groups mapped onto the tags that exist in the database. */
export const NATURE_GROUPS: { key: string; label: string; tags: string[]; blurb: string; cover?: { name: string; k: number } }[] = [
  { key: "mountain", label: "Mountains", tags: ["mountain"], blurb: "Granite towers, alpine ridges and the trails that climb them.", cover: { name: "Torres del Paine", k: 1 } },
  { key: "desert", label: "Deserts", tags: ["desert", "salt-flat"], blurb: "Dunes, salt flats and sandstone, shaped by wind and heat.", cover: { name: "Wadi Rum", k: 0 } },
  { key: "waterfall", label: "Waterfalls", tags: ["waterfall"], blurb: "Rivers that drop off cliffs, from single plunges to curtains of water.", cover: { name: "Angel Falls", k: 0 } },
  { key: "lake", label: "Lakes", tags: ["lake"], blurb: "Glacial, alpine and salt lakes, still and clear.", cover: { name: "Lake Bled", k: 0 } },
  { key: "forest", label: "Forests", tags: ["forest", "rainforest"], blurb: "Old woodland, cloud forest and rainforest canopies.", cover: { name: "Cocora Valley", k: 0 } },
  { key: "coast", label: "Oceans and coasts", tags: ["coast", "island", "reef"], blurb: "Sea cliffs, reefs and islands where land meets the ocean.", cover: { name: "Cliffs of Moher", k: 0 } },
];

/** Meteorological seasons in the visitor's (northern-hemisphere) calendar. */
export const SEASON_MONTHS: Record<string, number[]> = {
  spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2],
};

const worlds = {
  "gta-iii": { city: "Liberty City", era: "2001", deck: "CRT receiver" },
  "gta-vice-city": { city: "Vice City", era: "1986", deck: "Cassette deck" },
  "gta-san-andreas": { city: "San Andreas", era: "1992", deck: "Analog dash" },
  "gta-iv": { city: "Liberty City", era: "2008", deck: "Digital LCD" },
  "gta-v": { city: "Los Santos", era: "2013", deck: "Infotainment" },
  "gta-vi": { city: "Leonida", era: "c. 2026", deck: "Digital touchscreen" },
};

export type WorldSlug = keyof typeof worlds;

export function isWorldSlug(slug: string): slug is WorldSlug {
  return Object.hasOwn(worlds, slug);
}

export function getWorld(slug: string) {
  return isWorldSlug(slug) ? worlds[slug] : worlds["gta-iv"];
}

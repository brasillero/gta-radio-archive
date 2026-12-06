// The short code printed on a station badge, derived from the station's own name so that no
// call sign is ever invented. Shared by the badge and the station page's tuning scale.

/**
 * The FM frequency written in a station's name, in MHz, or null when the name has none.
 * "The Beat 102.7" gives 102.7, "Fever 105" gives 105. Bare integers only count inside the
 * 88–108 MHz band, so "Integrity 2.0", "IF99" and "K109" are not read as frequencies.
 */
export function stationFrequency(name: string): number | null {
  const decimal = /(?:^|\s)(\d{2,3}\.\d)(?=\s|$)/.exec(name);
  if (decimal?.[1]) return Number(decimal[1]);
  const integer = /(?:^|\s)(\d{2,3})(?=\s|$)/.exec(name);
  if (integer?.[1]) {
    const value = Number(integer[1]);
    if (value >= 88 && value <= 108) return value;
  }
  return null;
}

const MAX_LENGTH = 4;

/**
 * The badge code for a station name, decided by these rules in order:
 *
 * 1. A frequency in the name ("The Beat 102.7") is the code, shown with an FM unit.
 * 2. An abbreviation the name gives in parentheses ("Vice City Public Radio (VCPR)") is the code.
 * 3. Otherwise the name is split into words at spaces, hyphens, dashes and slashes, a leading
 *    "The" is dropped, and the words are read left to right: a word written entirely in capitals
 *    or digits ("MSX", "DST", "IF99", "L.C.H.C." without its dots) or a number ("2.0") is kept
 *    whole when it has at most four characters, and any other word gives its first letter.
 *    A piece that would push the code past four characters is skipped.
 * 4. A code of one character (a one-word name such as "The Lab") becomes the first four letters
 *    of that word instead.
 *
 * Examples: "Double Clef FM" DCFM, "K-DST" KDST, "MSX FM" MSX, "Non-Stop-Pop FM" NSP,
 * "Radio Los Santos" RLS, "Integrity 2.0" I2.0, "The Journey" JOUR.
 */
export function stationCode(name: string): { code: string; isFrequency: boolean } {
  const frequency = /(?:^|\s)(\d{2,3}(?:\.\d)?)(?=\s|$)/.exec(name)?.[1];
  if (frequency && stationFrequency(name) !== null) return { code: frequency, isFrequency: true };

  const abbreviation = /\(([A-Z0-9]{2,4})\)/.exec(name)?.[1];
  if (abbreviation) return { code: abbreviation, isFrequency: false };

  const words = name
    .replace(/\([^)]*\)/g, " ")
    .split(/[\s\-–—/]+/)
    .filter((word) => /[A-Za-z0-9]/.test(word));
  if (words.length > 1 && words[0]?.toLowerCase() === "the") words.shift();

  let code = "";
  for (const word of words) {
    const bare = word.replace(/\./g, "");
    const whole = /^\d+(?:\.\d+)?$/.test(word) ? word : /^[A-Z0-9]+$/.test(bare) ? bare : null;
    const piece = whole && whole.length <= MAX_LENGTH ? whole : (bare[0] ?? "").toUpperCase();
    if (code.length + piece.length <= MAX_LENGTH) code += piece;
  }

  if (code.length <= 1) {
    const word = (words[0] ?? name).replace(/[^A-Za-z0-9]/g, "");
    code = word.slice(0, MAX_LENGTH).toUpperCase();
  }
  return { code, isFrequency: false };
}

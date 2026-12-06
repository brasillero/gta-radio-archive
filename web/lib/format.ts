// Display helpers shared by server pages and the search client.

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export const UNDATED_LABEL = "Date unconfirmed";

/** Formats an ISO calendar date in UTC so build and browser output match. */
export function formatDate(isoDate: string | null): string {
  if (!isoDate) return UNDATED_LABEL;
  return dateFormat.format(new Date(`${isoDate}T00:00:00Z`));
}

const listFormat = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

export function formatList(items: readonly string[]): string {
  return listFormat.format(items);
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? singular : pluralForm}`;
}

const SERIES = "Grand Theft Auto";

/**
 * Splits a catalog game name into the series prefix and the part that
 * tells the games apart, without changing any characters:
 * "Grand Theft Auto: Vice City" gives ["Grand Theft Auto:", "Vice City"].
 */
export function gameTitleParts(name: string): { series: string; distinct: string } {
  const match = new RegExp(`^(${SERIES}:?)\\s+(.+)$`).exec(name);
  if (!match?.[1] || !match[2]) return { series: "", distinct: name };
  return { series: match[1], distinct: match[2] };
}

/** Short label for compact navigation: "GTA IV", "Vice City". */
export function gameShortName(name: string): string {
  const { series, distinct } = gameTitleParts(name);
  if (!series) return name;
  return /^[IVX]+$/.test(distinct) ? `GTA ${distinct}` : distinct;
}

/** Readable labels for source links: the host name, numbered when a host repeats. */
export function sourceLinks(urls: readonly string[]): { href: string; label: string }[] {
  const hosts = urls.map((url) => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  });
  const totals = new Map<string, number>();
  for (const host of hosts) totals.set(host, (totals.get(host) ?? 0) + 1);
  const seen = new Map<string, number>();
  return urls.map((href, index) => {
    const host = hosts[index] ?? href;
    const count = (seen.get(host) ?? 0) + 1;
    seen.set(host, count);
    return { href, label: (totals.get(host) ?? 0) > 1 ? `${host} (${count})` : host };
  });
}

/** Platform names kept on one line ("Xbox 360", "PlayStation 3", "PS4"), so a number never sits alone. */
export function keepPlatformsTogether(text: string): string {
  return text.replace(/\b(Xbox|PlayStation|PS) (\d+|One|Series [XS])\b/g, "$1\u00a0$2");
}

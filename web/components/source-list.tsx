import { sourceLinks } from "@/lib/format";

/** "Sources: gta.wiki, rockstargames.com" with each host linking to the cited page. */
export function SourceList({ urls, className }: { urls: readonly string[]; className?: string }) {
  if (urls.length === 0) return null;
  const links = sourceLinks(urls);
  return (
    <p className={className ? `sources ${className}` : "sources"}>
      <span className="sources__label">{links.length === 1 ? "Source: " : "Sources: "}</span>
      {links.map((link, index) => (
        <span key={link.href}>
          <a href={link.href} rel="external noreferrer">
            {link.label}
          </a>
          {index < links.length - 1 ? ", " : null}
        </span>
      ))}
    </p>
  );
}

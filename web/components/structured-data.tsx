import { absoluteUrl, SITE_NAME, SITE_URL } from "@/lib/seo";

type Crumb = { name: string; href: string };

export function StructuredData({ trail = [] }: { trail?: Crumb[] }) {
  const data = trail.length === 0
    ? { "@type": "WebSite", name: SITE_NAME, url: SITE_URL }
    : {
        "@type": "BreadcrumbList",
        itemListElement: [{ name: SITE_NAME, href: "/" }, ...trail].map(({ name, href }, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name,
          item: absoluteUrl(href),
        })),
      };
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

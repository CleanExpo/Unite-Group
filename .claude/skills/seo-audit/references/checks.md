# Audit checklist

Technical: status codes, redirects, canonical, robots and sitemap, indexability, mobile rendering, page speed (quote the audit tool's numbers with the date).

On-page: one h1; title and meta unique across the site and within length limits; body text not duplicated across pages (shingle comparison); images have alt text and real file names.

Schema: JSON-LD parses; each type matches something visible on the page; author is a Person who is visibly named; organisation or LocalBusiness details match `site.md`; BreadcrumbList matches the path. Flag markup added only to chase FAQ or HowTo rich results.

Internal links: every internal href resolves; each important page has inbound links from related pages; anchors describe the target; links point at URLs in `keyword-map.md`.

Evidence (E-E-A-T): first-hand proof near the top of the page; a named author with a bio page; photos that are the client's own.

Scaled content: pages that differ only by a place or product name are a risk under Google's scaled content abuse policy. Flag the set and recommend merging into one existing page rather than rewriting each. Check the current policy with `live-verify`; never quote it from memory.

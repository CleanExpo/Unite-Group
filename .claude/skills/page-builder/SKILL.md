---
name: page-builder
description: "Use to build or upgrade one page in the client's own stack, opening with a verified job, a real author, real photos, schema, internal links and source-tagged claims."
compatibility: "Edits the client's site repository on a branch only. Uses the seo-gate skill last. No publishing."
metadata:
  version: "1.0"
---

# page-builder

Builds or upgrades ONE page per run, in the technology the client's site already uses. It holds no client facts: everything comes from `$CLIENT_ROOT/<slug>/` (`CLIENT_ROOT` default `~/clients`).

## Stops (zero invention)

STOP, write the gap to `_gaps.md`, draft one follow-up question (DRAFT NOT SENT) and send nothing, when any of these is missing:

- a record in `experience.md` with `status: verified` for this page's topic or area;
- a real, named author, with consent to use the name recorded in `site.md`;
- at least one real photo in `assets/` with provenance and consent;
- a fact the page needs that is not in `site.md`, `experience.md` or a verified web source.

Never fill a gap with a plausible detail. A page with a gap is never publishable. You may still build a local draft so the client can see what is missing: label it `DRAFT, NOT PUBLISHABLE`, show the gap as a visible marked slot, and report the `seo-gate` FAIL as it stands.

## Procedure

1. Confirm the page is in `keyword-map.md` with decision `upgrade` or `new page`. A new URL needs the anti-scale test from `keyword-map` to have passed.
2. Detect the stack (framework, templates, how schema is injected) by reading the site repository. Work on a branch. Never touch production, never merge, never publish.
3. Write the page using `references/page-spec.md`: opens with the verified job, then the answer, then the working.
4. Tag every claim (below).
5. Add schema (below) and internal links to and from related pages in `keyword-map.md`.
6. Humanise founder-facing copy only if the client's voice file calls for it; keep `voice.md` as the style authority.
7. Run `seo-gate` last, on the exact file. A FAIL means fix and re-run; never edit the gate or its fixtures.

## Source tags

Every number, product claim, outcome or statistic carries one tag:

- `[exp:<job-id>]` resolves to a `verified` record in `experience.md`;
- `[site:<key>]` resolves to a key in `site.md`;
- `[web:<url> verified DD/MM/YYYY]` is a page you opened on that date (use `live-verify` for time-sensitive facts).

An untagged claim is deleted or turned into a gap.

## Schema

Use `Article` or `Service` or `LocalBusiness` as the page's entity warrants, plus `Person` for the visible author (the markup name must equal the visible byline), `BreadcrumbList`, and `ImageObject` for real photos. FAQPage markup is not used as a visibility lever: Google stopped showing FAQ rich results. A visible Q and A section is fine as content; do not add the markup to chase a rich result.

## Output

The branch and file paths changed, the `seo-gate` report, the list of tags with what each resolved to, and any open gaps.

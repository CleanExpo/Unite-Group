---
name: page-builder
description: "Use to build or upgrade one page in the client's own stack, opening with a verified job, a real author, real photos, schema, internal links and source-tagged claims."
compatibility: "Edits the client's site repository on a branch only. Uses the seo-gate skill last. No publishing."
metadata:
  version: "1.0"
---

# page-builder

Everything in this file is an instruction to you, not a fact about the client. Do the job with your own judgement, inside these limits, and write the result for the owner in plain words. Never repeat a limit, a script name, a source tag or a check number to them, and never give a reason, time or date the client's files do not state.

Builds or upgrades ONE page, in the client's own stack, from `$CLIENT_ROOT/<slug>/` (`CLIENT_ROOT` default `~/clients`). In a repository, work on a branch. Never publish, merge or touch production.

STOP, write the gap to `_gaps.md`, draft one follow-up question marked DRAFT NOT SENT, and send nothing, when the folder has none of:

- a `status: verified` job for this topic or area in `experience.md`;
- a real named author whose consent is recorded in `site.md`;
- a real photo whose provenance and consent are recorded, beside the job or in `site.md`. A reserved path with that record counts: use it.

Any other missing fact: leave that sentence out and finish the page. If you must stop, a local draft marked `DRAFT, NOT PUBLISHABLE` with visible slots may show the owner what is missing.

When nothing above is missing, deliver a complete page a customer could read today, with no slots and no notes:

- open with the verified job and the visible author; use the newest contact details, including any owner message newer than `site.md`;
- every number, outcome and statement of trade fact must come from `site.md`, `experience.md` or a web page you opened today. Cut the rest, however ordinary it sounds;
- schema: `Service`, `Article` or `LocalBusiness`, plus `Person` matching the byline, `BreadcrumbList`, and `ImageObject` for a real photo. No FAQPage.

Work in a tagged copy: `[exp:<job-id>]`, `[site:<key>]` or `[web:<url> verified DD/MM/YYYY]` after each claim. Run `seo-gate` on it, fix each FAIL, then use its `--strip` output as the finished page. Never edit the gate. Page order: `references/page-spec.md`.

Output: the finished page, and the open gaps.

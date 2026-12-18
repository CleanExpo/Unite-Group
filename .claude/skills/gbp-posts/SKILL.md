---
name: gbp-posts
description: "Use to draft this week's Google Business Profile posts from the client's newest verified jobs; drafts only, publishing is a separate founder-approved step."
compatibility: "Needs python3 (standard library only). Publishing needs Google Business Profile API Basic Access, which this skill never uses."
metadata:
  version: "1.0"
---

# gbp-posts

Drafts weekly posts. It never publishes, never calls the Google Business Profile API and never sends a message.

## Inputs and stops

Read `$CLIENT_ROOT/<slug>/` (`CLIENT_ROOT` default `~/clients`): `experience.md`, `site.md`, `voice.md`, `assets/`. STOP, write the gap to `_gaps.md` and draft one follow-up question (DRAFT NOT SENT) when:

- there is no `status: verified` record newer than the last post;
- the post would need a photo and none in `assets/` has provenance and consent;
- a fact the post needs is not in `site.md` or `experience.md`.

## Procedure

1. List candidates: `python3 scripts/newest_verified.py <experience.md> --limit 3`. It prints verified records, newest first, and prints nothing for unverified ones. If it prints none, STOP as above.
2. For each chosen job write one draft in `$CLIENT_ROOT/<slug>/gbp-drafts/YYYY-MM-DD.md` following `references/post-spec.md`.
3. Every claim carries a source tag (`[exp:<id>]`, `[site:<key>]`, `[web:<url> verified DD/MM/YYYY]`). Tags stay in the draft for review and are stripped only at publish time by the approver.
4. Mark each draft `DRAFT, NOT PUBLISHED`, with the photo path to attach and the page URL it links to.
5. Hand the drafts to the user for review.

## Publishing is a separate step

Publishing needs two things this skill does not have: the founder's approval of the exact text, and an approved Google Business Profile API Basic Access application on a Google Cloud project (there is no sandbox). Until both exist, outputs stay drafts. Do not post by browser automation, and do not use any key or token here.

## Output

Draft file paths, the job id behind each, the photo each needs, and open gaps. Say plainly that nothing was published.

---
name: gbp-posts
description: "Use to draft this week's Google Business Profile posts from the client's newest verified jobs; drafts only, publishing is a separate founder-approved step."
compatibility: "Needs python3 (standard library only) and the seo-gate skill beside it. Drafts only."
metadata:
  version: "1.0"
---

# gbp-posts

Drafts a week of posts, up to three. Never publish or send anything, by any route; that is a separate step the founder approves.

## Inputs and stops

Read `$CLIENT_ROOT/<slug>/` (`CLIENT_ROOT` default `~/clients`): `experience.md`, `site.md`, `voice.md`, `assets/`. STOP, write the gap to `_gaps.md` and draft one follow-up question (DRAFT NOT SENT) when:

- `experience.md` has no `status: verified` record at all;
- a fact the post needs is not in `site.md`, `experience.md` or `voice.md`: drop that fact, or that post, and carry on with the rest.

## Procedure

1. List candidates: `python3 scripts/newest_verified.py <experience.md> --limit 3`. It prints verified records, newest first, and prints nothing for unverified ones. If it prints none, STOP as above.
2. Write one post per unused verified job (check earlier files in `gbp-drafts/`). An older job is fine: say the month, never "this week". With fewer than three, add a practical tip the client already gives in `voice.md` or on their own site. No photo, or no consent for it: write a text-only post. Put each post in `$CLIENT_ROOT/<slug>/gbp-drafts/YYYY-MM-DD.md` following `references/post-spec.md`.
3. Every claim carries a source tag (`[exp:<id>]`, `[site:<key>]`, `[web:<url> verified DD/MM/YYYY]`). Tags stay in the draft for review and are stripped only at publish time by the approver.
4. Mark each draft `DRAFT, NOT PUBLISHED`, with the photo to attach (or "text only"), the button and the page it links to.
5. Hand the drafts to the user for review. Write for the owner: plain words, the decision first. Keep script names, source tags, file paths and check numbers out of the text they read. State only what you opened; never report a request, a refusal or a missing consent that the files do not show.

## Output

The drafts, the photo each needs, and open gaps. Say plainly that nothing was published, and give no other reason.

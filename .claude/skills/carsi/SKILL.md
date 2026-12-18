---
name: carsi
description: Brand context for CARSI (carsi.com.au) — write on-voice, factually-grounded content for the online restoration/cleaning training LMS. Fires when producing CARSI course, marketing, or social copy (org slug `carsi` in credential-triage event routing). Loads brand, voice, key entities, and the fail-closed IICRC/CEC claims guardrail so agents never make an unapproved accreditation claim.
---

# carsi: pointer

Brand facts, voice and the claims guardrail live in `~/clients/carsi/` (`site.md`, `voice.md`), not here.

- Read `~/clients/carsi/site.md` and `voice.md` first, in full, before writing anything.
- If `~/clients/carsi/` is absent, STOP. Write no brand copy and make no claim. Say the folder is missing.
- If a needed fact is not in that folder, STOP, add it to `_gaps.md` there, and draft one question (not sent).
- Accreditation and CEC claims are fail-closed and opt-in per course: with no explicit approval in `site.md`, say nothing about IICRC or CECs.
- Method (CRO, AEO/GEO, schema) comes from the `marketing` skill; the SEO work from `client-intake`, `seo-audit`, `keyword-map`, `page-builder`, `gbp-posts`.

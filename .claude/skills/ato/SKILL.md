---
name: ato
description: Brand context for the ITR Button tax app (ato-ai.app) — write on-voice, factually-grounded, compliance-safe content. Fires when producing content for this AI tax-return-intake tool (org slug `ato` in credential-triage event routing). Loads brand, voice, key entities, and the CRITICAL guardrail that separates it from the government ATO and keeps every claim inside TASA s90-5 (tool, not tax-agent service).
---

# ato: pointer

Brand facts, voice and the claims guardrail live in `~/clients/ato/` (`site.md`, `voice.md`), not here.

- Read `~/clients/ato/site.md` and `voice.md` first, in full, before writing anything.
- If `~/clients/ato/` is absent, STOP. Write no brand copy and make no claim. Say the folder is missing.
- If a needed fact is not in that folder, STOP, add it to `_gaps.md` there, and draft one question (not sent).
- This is NOT the government ATO and NOT a registered tax-agent service (a tool, not a tax agent). Never imply either.
- Method (CRO, AEO/GEO, schema) comes from the `marketing` skill; the SEO work from `client-intake`, `seo-audit`, `keyword-map`, `page-builder`, `gbp-posts`.

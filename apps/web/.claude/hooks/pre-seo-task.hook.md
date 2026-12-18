---
name: pre-seo-task
type: hook
trigger: SEO-related tasks
priority: 2
blocking: false
version: 1.0.0
---

# Pre-SEO-Task Hook

Runs before SEO-related tasks to load Australian market context.

## Trigger Conditions

- Keyword research
- Content optimization
- Ranking analysis
- Competitive analysis
- Blue Ocean discovery

## Actions

### 1. Load the method
```
Load:
- .claude/skills/marketing/SKILL.md (method only; a brand skill writes the words)
- docs/research/the-glass-and-official-search-method.md (the glass, Google, Bing, cost)
```
Those two files are the SEO training. Do not load `australian-context.skill.md`,
`geo-australian.skill.md`, or `search-dominance.skill.md`. They are not in this
repo. Locale stays en-AU, DD/MM/YYYY, AUD, AEST/AEDT.

### 2. Load Market Data
```
Load:
- Primary markets: Brisbane, Sydney, Melbourne
- Australian regulations
- Local search patterns
- Competitor data (Australian market)
```

### 3. Set SERP Parameters
```python
location = "Brisbane, Queensland, Australia"
language = "en"
country = "au"
device = "desktop"  # Also check mobile
depth = 30  # signed-out Google stops here from 16/12/2026; do not buy a deeper window
```

### 4. Load Ranking History
```
IF tracking keyword:
  Load historical ranking data
  Load competitor positions
  Load SERP features history
```

## Integration

Called automatically when SEO Intelligence agent is invoked.

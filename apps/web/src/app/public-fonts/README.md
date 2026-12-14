# Public site fonts (self-hosted)

These woff2 files replace the `next/font/google` calls in `../public-display-fonts.ts`
(UNI-3871). Google's loader downloads font files from `fonts.gstatic.com` **during every
`next build`**, and it did not always get the same answer: on 10 to 11 December 2026 some
builds of the same commit received extra or different files. The /cards/order lettering
changed with them, so the zero-tolerance Cards order visual gate went red on unchanged pages.

Self-hosting gives every build the same bytes and removes the build-time network dependency
(the same move the Command Centre fonts made, see
`../(founder)/founder/command-centre/fonts/README.md`). `next/font/local` still fingerprints,
preloads and size-adjusts the files.

## What is here

| File | Family | Weights served | sha256 (first 12) |
|---|---|---|---|
| `manrope-latin.woff2` | Manrope | 400 to 700 (variable) | `8bd97e6bbbc1` |
| `fraunces-latin.woff2` | Fraunces | 500 to 700 (variable) | `c438757ed729` |
| `jetbrains-mono-latin.woff2` | JetBrains Mono | 400 to 600 (variable) | `2c32b9b3ee35` |

Each is the **latin** subset, matching the `subsets: ['latin']` the old calls declared. They
are byte-for-byte the files a normal build received from Google for those calls, so pages
draw exactly as before.

## Licence

All three families are licensed under the SIL Open Font License 1.1. The licence text ships
beside the binaries: `OFL-manrope.txt`, `OFL-fraunces.txt`, `OFL-jetbrainsmono.txt`.

## Refreshing

Only to pick up a new upstream release, and only together with new visual-gate baselines
taken from GitHub's own run output. Request the CSS with a modern browser User-Agent, take the
`/* latin */` `@font-face` block, download its `src` URL, and replace the file in place under
the same name, for example:

```
https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&display=swap
```

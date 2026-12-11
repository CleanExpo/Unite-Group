import localFont from 'next/font/local'

// UNI-3871: these three families used to come from next/font/google, which downloads the woff2 files
// from Google during every `next build`. Google did not always answer the same way: some builds got
// extra or different files, and the order page's lettering changed with them, which flipped the
// zero-tolerance visual gate. The latin files a normal build received now live in ./public-fonts
// (sha256 prefixes in its README), so every build serves the same bytes. Same CSS variables, same
// weights, same swap behaviour; only the loader changed. Refreshing: see ./public-fonts/README.md.

/** Body and UI on public marketing pages. */
const manrope = localFont({
  src: './public-fonts/manrope-latin.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-manrope',
  display: 'swap',
  preload: false,
})

/** Headlines and display type on public marketing pages. */
const fraunces = localFont({
  src: './public-fonts/fraunces-latin.woff2',
  weight: '500 700',
  style: 'normal',
  variable: '--font-fraunces',
  display: 'swap',
  preload: false,
  adjustFontFallback: 'Times New Roman',
})

/** Labels, eyebrows, and data on public marketing pages. */
const jetbrainsMono = localFont({
  src: './public-fonts/jetbrains-mono-latin.woff2',
  weight: '400 600',
  style: 'normal',
  variable: '--font-jetbrains-mono',
  display: 'swap',
  preload: false,
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
})

export { fraunces, jetbrainsMono, manrope }

export const publicDisplayFontClassName = `${manrope.variable} ${fraunces.variable} ${jetbrainsMono.variable}`

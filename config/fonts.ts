import localFont from "next/font/local";

/*
 * Every family is served from the repository (`styles/fonts/`, each with its
 * SIL Open Font License), never fetched from Google Fonts at build time: that
 * fetch failed often enough to stop production builds (DID-13404). The files
 * are the latin subset Google served for the same weights, and each keeps
 * Google's family name (`declarations`), so CSS that names a family directly
 * ("Manrope" in alder.css, "Inter" in the fallbacks) still matches it.
 * Inter's latin face carries Google's latin unicode-range; its other subsets
 * load on demand from styles/fonts/inter/subsets.css.
 */

/**
 * Inter is the brand's only typeface. The design system uses it for body,
 * headings AND the tracked all-caps eyebrows (`font-mono` in the Tailwind
 * preset resolves to Inter too), so one family covers the whole app. Weights
 * stop at 600: the system forbids headings heavier than 500 and reserves 600
 * for prominent headings.
 */
export const fontSans = localFont({
  src: "../styles/fonts/inter/Inter-latin-wght.woff2",
  variable: "--font-sans",
  display: "swap",
  declarations: [
    { prop: "font-family", value: "Inter" },
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
  weight: "400 600",
});

/**
 * The industry demos' own type. Didit Grotesk (the design system's face, the
 * same file didit.me serves) sets the Demo Center bar, the live layer and the
 * hub; each customer app brings its own family, never Didit's.
 */
export const fontDidit = localFont({
  src: "../styles/fonts/DiditGrotesk-Variable.woff2",
  variable: "--font-didit",
  display: "swap",
  weight: "300 800",
});

export const fontDiditMono = localFont({
  src: "../styles/fonts/DiditGroteskMono-Variable.woff2",
  variable: "--font-didit-mono",
  display: "swap",
});

/** The console view replicates the console, which is set in Inter. */
export const fontInter = localFont({
  src: "../styles/fonts/inter/Inter-latin-wght.woff2",
  variable: "--font-inter",
  display: "swap",
  declarations: [
    { prop: "font-family", value: "Inter" },
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
  weight: "400 600",
});

/** Aurora Play, the casino. */
export const fontSora = localFont({
  src: "../styles/fonts/sora/Sora-latin-wght.woff2",
  variable: "--font-sora",
  display: "swap",
  declarations: [{ prop: "font-family", value: "Sora" }],
  weight: "400 800",
});

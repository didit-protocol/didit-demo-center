import localFont from "next/font/local";

/** Northmarket's own type: Fraunces for headings, DM Sans for the rest. */
export const fontFraunces = localFont({
  src: "../../styles/fonts/fraunces/Fraunces-latin-wght.woff2",
  variable: "--font-fraunces",
  display: "swap",
  declarations: [{ prop: "font-family", value: "Fraunces" }],
  weight: "500 600",
});

export const fontDmSans = localFont({
  src: "../../styles/fonts/dm-sans/DMSans-latin-wght.woff2",
  variable: "--font-dm-sans",
  display: "swap",
  declarations: [{ prop: "font-family", value: "DM Sans" }],
  weight: "400 700",
});

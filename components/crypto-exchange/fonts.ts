import localFont from "next/font/local";

/** Kestrel's own type: Space Grotesk, with IBM Plex Mono for every figure. */
export const fontKestrelSans = localFont({
  src: "../../styles/fonts/space-grotesk/SpaceGrotesk-latin-wght.woff2",
  variable: "--font-ks-sans",
  display: "swap",
  declarations: [{ prop: "font-family", value: "Space Grotesk" }],
  weight: "400 700",
});

export const fontKestrelMono = localFont({
  src: [
    {
      path: "../../styles/fonts/ibm-plex-mono/IBMPlexMono-latin-400.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../styles/fonts/ibm-plex-mono/IBMPlexMono-latin-500.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../styles/fonts/ibm-plex-mono/IBMPlexMono-latin-600.woff2",
      weight: "600",
      style: "normal",
    },
  ],
  variable: "--font-ks-mono",
  display: "swap",
  declarations: [{ prop: "font-family", value: "IBM Plex Mono" }],
});

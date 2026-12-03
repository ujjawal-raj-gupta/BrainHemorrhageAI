import type { Metadata, Viewport } from "next";
import { Caveat, IBM_Plex_Mono, Instrument_Serif, Manrope } from "next/font/google";

import { AppProviders } from "@/components/providers/app-providers";
import { SiteFrame } from "@/components/site/frame";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

import "./globals.css";
import "@/components/site/blueprint.css";

const sans = Manrope({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-sans-brand",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-mono-brand",
  display: "swap",
});

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-instrument",
  display: "swap",
});

const script = Caveat({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-script",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#F5F6F3",
};

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — research software`,
    template: `%s | ${APP_NAME}`,
  },
  description: APP_TAGLINE,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${serif.variable} ${script.variable}`} suppressHydrationWarning>
      <body>
        <a href="#main-content" className="bp-skip">
          Skip to content
        </a>
        <AppProviders>
          <SiteFrame>
            <main id="main-content">{children}</main>
          </SiteFrame>
        </AppProviders>
      </body>
    </html>
  );
}

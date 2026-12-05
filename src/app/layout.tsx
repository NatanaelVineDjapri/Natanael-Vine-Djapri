import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Montserrat } from "next/font/google";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { getProfile } from "@/lib/data/profile";
import "./globals.css";

const sans = Montserrat({
  variable: "--ff-body",
  subsets: ["latin"],
  display: "swap",
});

const mono = IBM_Plex_Mono({
  variable: "--ff-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
  display: "swap",
});

// Satoshi (Indian Type Foundry, ITF Free Font License via fontshare.com).
// Not on Google Fonts, so the variable files are self-hosted from ./fonts.
const display = localFont({
  variable: "--ff-display",
  src: [
    { path: "./fonts/Satoshi-Variable.woff2", weight: "300 900", style: "normal" },
    { path: "./fonts/Satoshi-VariableItalic.woff2", weight: "300 900", style: "italic" },
  ],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getProfile();

  return {
    title: {
      default: `${profile.name} / ${profile.role}`,
      template: `%s / ${profile.name}`,
    },
    description: profile.intro,
    keywords: [profile.name, "portofolio", "software engineer", "frontend", "web developer"],
    authors: [{ name: profile.name }],
    creator: profile.name,
    openGraph: {
      type: "website",
      locale: "en_US",
      title: `${profile.name} / ${profile.role}`,
      description: profile.intro,
      siteName: profile.name,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#08080a",
  colorScheme: "dark",
};

/**
 * True root — shared by both the public site (./(site)) and the dashboard
 * (./dashboard). Keep this to html/body/fonts only; site-only chrome
 * (Navbar, Footer, grain/cursor effects) lives in (site)/layout.tsx so the
 * dashboard never inherits it.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} ${display.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-ink text-paper min-h-dvh">
        {children}
        <Analytics />
      </body>
    </html>
  );
}

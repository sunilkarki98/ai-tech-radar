import { Analytics } from "@vercel/analytics/next";
import localFont from "next/font/local";
import Script from "next/script";
import type { Metadata, Viewport } from "next";
import { jsonLdScriptAttributes } from "@/lib/breadcrumb-schema";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const fraunces = localFont({
  src: "./fonts/fraunces-latin-400-700.woff2",
  variable: "--font-display",
  weight: "400 700",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

const plexSans = localFont({
  src: "./fonts/ibm-plex-sans-latin-400-700.woff2",
  variable: "--font-body",
  weight: "400 700",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "Helvetica", "Arial", "sans-serif"],
});

const plexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
});

const rawGaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
const GA_MEASUREMENT_ID = /^G-[A-Z0-9]+$/i.test(rawGaId) ? rawGaId : "";

const siteDescription =
  "An open observatory for AI apps, open-source projects, models, and tech news — collected daily, ranked by observed signals, and linked to every source.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "AI Tools, Open-Source AI & Tech Trends | AI Tech Radar",
    template: "%s | AI Tech Radar",
  },
  description: siteDescription,
  applicationName: "AI Tech Radar",
  category: "technology",
  creator: "AI Tech Radar",
  publisher: "AI Tech Radar",
  keywords: [
    "AI tools",
    "open-source AI",
    "AI projects",
    "developer tools",
    "open-source software",
    "AI agents",
    "MCP servers",
    "technology discovery",
    "Hugging Face Spaces",
    "Hacker News",
  ],
  alternates: {
    canonical: "/",
    types: {
      "application/rss+xml": "/rss.xml",
    },
  },
  openGraph: {
    title: "AI Tools, Open-Source AI & Tech Trends | AI Tech Radar",
    description: siteDescription,
    url: "/",
    siteName: "AI Tech Radar",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "AI Tools, Open-Source AI & Tech Trends — AI Tech Radar",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Tools, Open-Source AI & Tech Trends | AI Tech Radar",
    description: siteDescription,
    images: ["/opengraph-image"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#f6f7f5",
  colorScheme: "light",
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "AI Tech Radar",
      url: siteUrl,
      description: siteDescription,
      inLanguage: "en",
    },
    {
      "@type": "SoftwareApplication",
      name: "AI Tech Radar",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Web",
      url: siteUrl,
      description: siteDescription,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${fraunces.variable} ${plexSans.variable} ${plexMono.variable}`}
    >
      <body suppressHydrationWarning>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <script {...jsonLdScriptAttributes(structuredData)} />
        {children}
        {GA_MEASUREMENT_ID ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){window.dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_MEASUREMENT_ID}');
              `}
            </Script>
          </>
        ) : null}
        <Analytics />
      </body>
    </html>
  );
}

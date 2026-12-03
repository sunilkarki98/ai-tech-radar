import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://ai-tech-radar-murex.vercel.app";

const siteDescription =
  "Find useful AI tools, open-source projects, developer libraries, emerging technology and technical discussions. Evidence-led discovery for developers, startup founders and technology creators.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "AI Tech Radar — Find technology worth exploring",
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
    title: "AI Tech Radar — Find technology worth exploring",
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
        alt: "AI Tech Radar — Find technology worth exploring",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Tech Radar — Find technology worth exploring",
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
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
          }}
        />
        {children}
        <Analytics />
      </body>
    </html>
  );
}

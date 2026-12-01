import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://ai-tech-radar.vercel.app"),
  title: {
    default: "AI Tech Radar — Technology worth paying attention to",
    template: "%s | AI Tech Radar",
  },
  description:
    "Discover useful AI tools, open-source projects, emerging technology and developer discussions. Evidence-led discovery for developers, founders and technology creators.",
  applicationName: "AI Tech Radar",
  openGraph: {
    title: "AI Tech Radar",
    description:
      "Find technology worth paying attention to. Skip the noise.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0e12",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
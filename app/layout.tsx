import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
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
      "A free technology discovery tool for developers, startup founders and technology creators.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#f4f6f2",
  colorScheme: "light",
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
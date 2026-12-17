import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";
const scriptSrc = [
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://va.vercel-scripts.com",
  ...(isDevelopment ? ["'unsafe-eval'"] : []),
].join(" ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      {
        source: "/dashboard",
        destination: "/explore",
        permanent: true,
      },
      {
        source: "/open-source-radar",
        destination: "/explore",
        permanent: true,
      },
      {
        source: "/tools",
        destination: "/explore",
        permanent: true,
      },
      {
        source: "/explore",
        has: [{ type: "query", key: "view", value: "trending" }],
        destination: "/trending",
        permanent: false,
      },
      {
        source: "/tools/discovered/:slug",
        destination: "/explore",
        permanent: true,
      },
      {
        source: "/workflows",
        destination: "/explore",
        permanent: true,
      },
      {
        source: "/workflows/:slug",
        destination: "/explore",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              "frame-ancestors 'none'",
              "form-action 'self'",
              scriptSrc,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https://github.com https://avatars.githubusercontent.com https://openrouter.ai",
              "font-src 'self'",
              "connect-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://va.vercel-scripts.com",
              "worker-src 'self'",
            ].join("; "),
          },
        ],
      },
      {
        source: "/app-icons/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;

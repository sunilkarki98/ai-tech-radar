import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      {
        source: "/dashboard",
        destination: "/open-source-radar",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      {
        source: "/dashboard",
        destination: "/explore",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

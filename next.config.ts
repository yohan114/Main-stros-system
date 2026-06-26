import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  images: {
    formats: ["image/webp"],
    deviceSizes: [640, 1080, 1920],
    minimumCacheTTL: 86400, // 1 day
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: false,
  reactCompiler: true,
  allowedDevOrigins: ["192.168.1.7"],
  images: {
    localPatterns: [
      { pathname: "/api/media" },
      { pathname: "/api/media/public" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

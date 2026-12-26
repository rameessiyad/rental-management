import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // The shared package ships TypeScript source.
  transpilePackages: ["@rental/shared"],
  turbopack: { root: path.join(import.meta.dirname, "../..") },
};

export default nextConfig;

import path from "node:path";
import { API_PREFIX } from "@rental/shared";
import type { NextConfig } from "next";

// Where this server forwards API calls. NEXT_PUBLIC_API_URL is the former name.
const apiUrl = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // The shared package ships TypeScript source.
  transpilePackages: ["@rental/shared"],
  turbopack: { root: path.join(import.meta.dirname, "../..") },
  // The API is served from the web origin, so its cookies are first-party and SameSite works.
  rewrites: async () => [
    { source: `${API_PREFIX}/:path*`, destination: `${apiUrl}${API_PREFIX}/:path*` },
  ],
};

export default nextConfig;

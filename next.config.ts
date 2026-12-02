import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produces .next/standalone, which the Dockerfile copies for Fly.io.
  output: "standalone",
  // libSQL ships a native binary, so it must be loaded from node_modules, not bundled.
  serverExternalPackages: ["@libsql/client", "libsql"],
  cacheComponents: true,
  partialPrefetching: true,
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

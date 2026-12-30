import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produces .next/standalone, which the Dockerfile copies for Fly.io.
  output: "standalone",
  // libSQL ships a native binary, so it must be loaded from node_modules, not bundled.
  serverExternalPackages: ["@libsql/client", "libsql"],
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // src/proxy.ts makes Next keep every request body in memory, even a stranger's. The default of 10 MB each
    // let a few dozen large requests crash the server. What is over the limit is cut off, so keep this above
    // the largest thing an app takes in: Shop World's pictures, 3 MB.
    proxyClientMaxBodySize: "4mb",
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

import type { NextConfig } from "next";

// The robot archive is its own Fly app, shown at /robots on this site. See docs/deployment.md.
const robotArchive =
  process.env.ROBOT_ARCHIVE_URL ?? "https://beartools-robots.fly.dev";

const nextConfig: NextConfig = {
  // Produces .next/standalone, which the Dockerfile copies for Fly.io.
  output: "standalone",
  // libSQL ships a native binary, so it must be loaded from node_modules, not bundled.
  serverExternalPackages: ["@libsql/client", "libsql"],
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    return [
      { source: "/robots", destination: `${robotArchive}/robots` },
      {
        source: "/robots/:path*",
        destination: `${robotArchive}/robots/:path*`,
      },
    ];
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

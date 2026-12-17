import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: "security",
  },
  // Browser tests use a different API origin. Never let their compiled client
  // bundles overwrite the files served by an already-running local app.
  distDir: process.env.PLAYWRIGHT_TEST === "1" ? ".next-e2e" : ".next",
  rewrites() {
    return [{
      source: "/api/v1/:path*",
      destination: "https://nus-exchange-planner-api.vercel.app/api/v1/:path*",
    }];
  },
  redirects() {
    // Keep existing links working after the page rename, including selections.
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "nus-exchange-planner-web.vercel.app" }],
        destination: "https://nus-exchange-planner.vercel.app/:path*",
        permanent: true,
      },
      { source: "/compare", destination: "/mappings", permanent: true },
    ];
  },
};

export default nextConfig;

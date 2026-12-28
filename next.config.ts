import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs"],
  outputFileTracingIncludes: {
    "/api/templates/inspect": ["./src/lib/spreadsheets/xlsx-inspector.mjs"],
  },
  async headers() {
    return [
      {
        source: "/api/auth/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default nextConfig;

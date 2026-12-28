import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs", "mammoth", "pdfjs-dist"],
  outputFileTracingIncludes: {
    "/api/extract": [
      "./src/lib/documents/document-parser.mjs",
      "./src/lib/documents/{pdf-reader,docx-reader}.ts",
      "./node_modules/pdfjs-dist/package.json",
      "./node_modules/pdfjs-dist/legacy/build/{pdf,pdf.worker}.mjs",
      "./node_modules/pdfjs-dist/{cmaps,standard_fonts}/**/*",
      "./node_modules/@napi-rs/canvas*/**/*",
    ],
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

import type { NextConfig } from "next";

const config: NextConfig = {
  // pdf.js loads its worker by path at runtime, so it must stay outside the bundle.
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "postgres"],
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "./node_modules/pdfjs-dist/standard_fonts/**"],
  },
  poweredByHeader: false,
};
export default config;

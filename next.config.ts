import type { NextConfig } from "next";

const config: NextConfig = {
  // pdf.js loads its worker by path at runtime, so it must stay outside the bundle.
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "postgres"],
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "./node_modules/pdfjs-dist/standard_fonts/**"],
  },
  poweredByHeader: false,
  // Stops `next dev` from writing AGENTS.md to the project root; docs live in docs/.
  agentRules: false,
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
};
export default config;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: import.meta.dirname,
  // The SQL migrations are read from disk at start-up, so the standalone build must carry them.
  outputFileTracingIncludes: { "/**": ["./migrations/*.sql"] },
  // Native and WebAssembly packages stay as plain Node modules rather than being bundled.
  serverExternalPackages: ["sharp", "heic-decode", "libheif-js", "pg"],
  poweredByHeader: false,
  typedRoutes: false,
  // Don't write AGENTS.md into the repo on `next dev`.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // proxy.ts runs on every request and Next buffers the body for it, cutting it off at 10 MB by default.
    // Photos may be up to 50 MB (MAX_UPLOAD_BYTES), so let a little more through; the upload route refuses
    // anything over the limit itself.
    proxyClientMaxBodySize: "60mb"
  }
};

export default nextConfig;

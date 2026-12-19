import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this folder so a lockfile in a parent directory
  // is never mistaken for the project root.
  turbopack: { root: path.resolve(__dirname) },
  outputFileTracingRoot: path.resolve(__dirname),
  // The Atlas used to have its own address. Browsers keep the #chapter.
  redirects: async () => [{ source: "/atlas", destination: "/", permanent: false }],
};

export default nextConfig;

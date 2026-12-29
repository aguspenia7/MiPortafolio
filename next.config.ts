import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.DOCKER_BUILD === "true" ? { output: "standalone" as const } : {}),
  serverExternalPackages: ["yahoo-finance2"],
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;

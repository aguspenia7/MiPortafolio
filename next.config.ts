import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["yahoo-finance2"],
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;

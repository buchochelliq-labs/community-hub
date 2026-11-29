import type { NextConfig } from "next";
import { HOST_DEFS } from "./lib/platform";
import { platform } from "./platform.config";

const nextConfig: NextConfig = {
  // The Docker image runs Next's standalone server; other hosts build their own.
  output: HOST_DEFS[platform.hosting].nextOutput,
};

export default nextConfig;

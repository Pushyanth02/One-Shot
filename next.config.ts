import type { NextConfig } from "next";
const basePath = process.env.PAGES === "1" ? "/One-Shot" : "";
const config: NextConfig = {
  output: "export",
  basePath,
  env: { NEXT_PUBLIC_BASE: basePath },
  trailingSlash: true,
  devIndicators: false,
  images: { unoptimized: true },
  webpack(config, { dev }) {
    if (dev && process.env.DISABLE_HMR === "true")
      config.watchOptions = { ignored: /.*/ };
    return config;
  },
};
export default config;

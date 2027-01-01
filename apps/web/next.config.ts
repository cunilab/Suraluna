import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  poweredByHeader: false,
  // Each language has its own root layout, so the 404 page brings its own.
  experimental: { cpus: 4, globalNotFound: true },
};

export default config;

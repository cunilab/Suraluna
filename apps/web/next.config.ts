import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  poweredByHeader: false,
  experimental: { cpus: 4 },
};

export default config;

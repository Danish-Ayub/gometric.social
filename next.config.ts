import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/og": ["./assets/*.ttf"] },
};
export default config;

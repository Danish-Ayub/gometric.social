import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/og": ["./assets/*.ttf"] },
  redirects: async () => [{ source: "/crowd-sizes", destination: "/drone-shows", permanent: true }],
};
export default config;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Set by the Dockerfile to build a small server without the full node_modules.
  output: process.env.BUILD_STANDALONE ? 'standalone' : undefined,
  images: {
    localPatterns: [
      { pathname: '/api/photos/**' },
      { pathname: '/assets/**', search: '' },
      { pathname: '/icons/**', search: '' },
    ],
  },
};

export default nextConfig;

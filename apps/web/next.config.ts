import type { NextConfig } from 'next';

const apiInternalUrl = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: [
    '@omniop/brand',
    '@omniop/contracts',
    '@omniop/economics',
    '@omniop/intelligence',
    '@omniop/spend',
    '@omniop/ui',
  ],
  // Same-site proxy: the browser talks to /api/*, so session cookies stay first-party.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiInternalUrl}/:path*` }];
  },
};

export default nextConfig;

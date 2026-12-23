import type { NextConfig } from 'next';
import { apiBaseUrl } from './lib/api-base';

// Read when the app is built: the web image must be built with the API's address (deploy/web.Dockerfile).
const apiInternalUrl = apiBaseUrl();

/**
 * Strict by default. Scripts allow inline code for Next's bootstrap and the no-flash theme
 * script (nonces would force every page to render dynamically); development adds eval for
 * hot reload. Everything else loads only from this origin, and no site may frame Omniop.
 */
const development = process.env.NODE_ENV !== 'production';
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${development ? ' ws:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  ...(development
    ? []
    : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  transpilePackages: [
    '@omniop/brand',
    '@omniop/contracts',
    '@omniop/archcompiler',
    '@omniop/chronotwin',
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

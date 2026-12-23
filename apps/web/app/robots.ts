import type { MetadataRoute } from 'next';

/** Search engines may read the public pages; not people's own pages, or every filter combination. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/account',
        '/admin',
        '/chat',
        '/projects',
        '/models?',
        '/models/compare',
      ],
    },
  };
}

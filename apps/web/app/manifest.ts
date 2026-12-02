import { BRAND } from '@omniop/brand';
import type { MetadataRoute } from 'next';
import { en } from '../lib/i18n/en';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: en.meta.title,
    short_name: 'Omniop',
    description: en.meta.description,
    start_url: '/',
    display: 'standalone',
    background_color: BRAND.dark.background,
    theme_color: BRAND.dark.background,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}

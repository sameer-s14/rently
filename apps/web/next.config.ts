import path from 'node:path';
import type { NextConfig } from 'next';

const api = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

const config: NextConfig = {
  // Read when the site is built, so rebuild after changing the address.
  rewrites: async () => [{ source: '/api/:path*', destination: `${api}/api/:path*` }],
  reactStrictMode: true,
  turbopack: { root: path.join(__dirname, '../..') },
  images: { remotePatterns: [{ protocol: 'https', hostname: 'lh3.googleusercontent.com' }], formats: ['image/avif', 'image/webp'] },
};
export default config;

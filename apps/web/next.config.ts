import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  turbopack: { root: path.join(__dirname, '../..') },
  images: { remotePatterns: [{ protocol: 'https', hostname: 'lh3.googleusercontent.com' }], formats: ['image/avif', 'image/webp'] },
};
export default config;
